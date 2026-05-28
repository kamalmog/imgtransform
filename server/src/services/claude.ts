import Anthropic from "@anthropic-ai/sdk";
import type { CanvasElement } from "../types.js";
import { nanoid } from "nanoid";

const MODEL = process.env.CLAUDE_MODEL || "claude-sonnet-4-6";

let client: Anthropic | null = null;
function getClient(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("ANTHROPIC_API_KEY is not set. Add it to your .env file.");
  }
  if (!client) client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return client;
}

type ImageMediaType = "image/png" | "image/jpeg" | "image/gif" | "image/webp";

/** Split a data URL into the pieces the Anthropic SDK expects. */
function parseDataUrl(dataUrl: string): { mediaType: ImageMediaType; data: string } {
  const match = /^data:([^;]+);base64,(.*)$/s.exec(dataUrl);
  if (!match) throw new Error("Expected a base64 data URL.");
  const mediaType = match[1] as ImageMediaType;
  return { mediaType, data: match[2] };
}

function imageBlock(dataUrl: string): Anthropic.ImageBlockParam {
  const { mediaType, data } = parseDataUrl(dataUrl);
  return { type: "image", source: { type: "base64", media_type: mediaType, data } };
}

/** Pull the first JSON value out of a model text response. */
function extractJson<T>(text: string): T {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.search(/[[{]/);
  if (start === -1) throw new Error("No JSON found in model response.");
  // Walk to the matching closing bracket.
  const open = candidate[start];
  const close = open === "[" ? "]" : "}";
  let depth = 0;
  for (let i = start; i < candidate.length; i++) {
    if (candidate[i] === open) depth++;
    else if (candidate[i] === close) {
      depth--;
      if (depth === 0) return JSON.parse(candidate.slice(start, i + 1)) as T;
    }
  }
  throw new Error("Unbalanced JSON in model response.");
}

interface RawElement {
  label?: string;
  box?: { x?: number; y?: number; w?: number; h?: number };
  color?: string;
}

function clamp01(n: unknown): number {
  const v = typeof n === "number" ? n : 0;
  return Math.min(1, Math.max(0, v));
}

/**
 * The "AI within the canvas": identifies distinct elements/structures in an
 * image, their bounding boxes (normalized) and dominant colors.
 */
export async function analyzeImage(dataUrl: string): Promise<CanvasElement[]> {
  const resp = await getClient().messages.create({
    model: MODEL,
    max_tokens: 2048,
    system:
      "You are the vision engine inside an image-editing canvas. You detect the " +
      "distinct, meaningful visual elements, objects, and structures in an image.",
    messages: [
      {
        role: "user",
        content: [
          imageBlock(dataUrl),
          {
            type: "text",
            text:
              "Identify the distinct elements in this image (objects, structures, " +
              "regions). For each, return:\n" +
              "- label: a short human-readable name\n" +
              "- box: bounding box as normalized floats x,y,w,h (origin top-left, 0..1)\n" +
              "- color: the dominant color of that element as a #RRGGBB hex string\n\n" +
              'Respond with ONLY a JSON array, e.g. [{"label":"sofa","box":{"x":0.1,"y":0.4,"w":0.3,"h":0.25},"color":"#8a6f4e"}]. ' +
              "Return at most 15 of the most significant elements.",
          },
        ],
      },
    ],
  });

  const text = resp.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n");

  const raw = extractJson<RawElement[]>(text);
  return raw.map((el) => ({
    id: nanoid(8),
    label: el.label?.trim() || "element",
    box: {
      x: clamp01(el.box?.x),
      y: clamp01(el.box?.y),
      w: clamp01(el.box?.w),
      h: clamp01(el.box?.h),
    },
    color: /^#[0-9a-fA-F]{6}$/.test(el.color || "") ? (el.color as string) : "#888888",
  }));
}

/**
 * Ask Claude to turn an agent's seeded prompt + uploaded images into an
 * explicit editing plan. The image engine consumes this plan to render output.
 */
export async function planEdits(
  agentPrompt: string,
  dataUrls: string[],
  extraInstruction?: string,
): Promise<string> {
  const resp = await getClient().messages.create({
    model: MODEL,
    max_tokens: 1024,
    system: agentPrompt,
    messages: [
      {
        role: "user",
        content: [
          ...dataUrls.map(imageBlock),
          {
            type: "text",
            text:
              (extraInstruction ? extraInstruction + "\n\n" : "") +
              "Based on your role above, describe in concrete terms how each image " +
              "should be processed/corrected/transformed. Be specific and actionable; " +
              "this plan will drive an image rendering engine.",
          },
        ],
      },
    ],
  });

  return resp.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
}
