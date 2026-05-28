import { nanoid } from "nanoid";
import { GoogleGenAI } from "@google/genai";
import OpenAI, { toFile } from "openai";
import type { EditAction, EngineName, PipelineImage } from "../types.js";

export interface ProcessInput {
  prompt: string;
  plan: string;
  images: string[]; // input data URLs
}

export interface RebuildInput {
  prompt: string;
  image: string; // the generated image being edited (data URL)
  actions: EditAction[];
}

export interface EngineResult {
  images: PipelineImage[];
  note: string;
}

/**
 * Pluggable image rendering backend. Each engine implements this interface and
 * is selected per-agent (see Agent.engine), so different agents can run on
 * different backends simultaneously.
 */
export interface ImageEngine {
  readonly name: EngineName;
  process(input: ProcessInput): Promise<EngineResult>;
  rebuild(input: RebuildInput): Promise<EngineResult>;
}

// ---- shared helpers ----

interface ParsedImage {
  mimeType: string;
  base64: string;
}

function parseDataUrl(dataUrl: string): ParsedImage {
  const match = /^data:([^;]+);base64,(.*)$/s.exec(dataUrl);
  if (!match) throw new Error("Expected a base64 data URL.");
  return { mimeType: match[1], base64: match[2] };
}

function toDataUrl(mimeType: string, base64: string): string {
  return `data:${mimeType};base64,${base64}`;
}

function summarizeActions(actions: EditAction[]): string {
  if (actions.length === 0) return "no changes";
  return actions
    .map((a) => {
      if (a.type === "move") return `move "${a.label}" to a new position`;
      if (a.type === "change") return `change "${a.label}" to ${a.instruction ?? "?"}`;
      return `remove "${a.label}"`;
    })
    .join("; ");
}

// ---- mock ----

/**
 * Passes images through unchanged so the full UI/data flow works without a
 * paid rendering backend. The `note` explains what a real engine would render.
 */
class MockEngine implements ImageEngine {
  readonly name = "mock" as const;

  async process({ images, plan }: ProcessInput): Promise<EngineResult> {
    return {
      images: images.map((dataUrl) => ({ id: nanoid(8), dataUrl })),
      note:
        "Mock renderer: returning the originals unchanged. A real engine would " +
        `apply this plan:\n${plan || "(no plan)"}`,
    };
  }

  async rebuild({ image, actions }: RebuildInput): Promise<EngineResult> {
    return {
      images: [{ id: nanoid(8), dataUrl: image }],
      note: `Mock renderer: returning the source image. A real engine would: ${summarizeActions(
        actions,
      )}.`,
    };
  }
}

// ---- gemini ----

class GeminiEngine implements ImageEngine {
  readonly name = "gemini" as const;
  private ai: GoogleGenAI;
  private model = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";

  constructor(apiKey: string) {
    this.ai = new GoogleGenAI({ apiKey });
  }

  /** Edit one image with a text instruction; returns the rendered images. */
  private async edit(instruction: string, dataUrls: string[]): Promise<PipelineImage[]> {
    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
      { text: instruction },
    ];
    for (const url of dataUrls) {
      const { mimeType, base64 } = parseDataUrl(url);
      parts.push({ inlineData: { mimeType, data: base64 } });
    }

    const response = await this.ai.models.generateContent({
      model: this.model,
      contents: [{ role: "user", parts }],
    });

    const out: PipelineImage[] = [];
    for (const candidate of response.candidates ?? []) {
      for (const part of candidate.content?.parts ?? []) {
        const inline = part.inlineData;
        if (inline?.data) {
          out.push({
            id: nanoid(8),
            dataUrl: toDataUrl(inline.mimeType || "image/png", inline.data),
          });
        }
      }
    }
    if (out.length === 0) throw new Error("Gemini returned no image data.");
    return out;
  }

  async process({ prompt, plan, images }: ProcessInput): Promise<EngineResult> {
    const instruction = `${prompt}\n\nApply the following to the provided image: ${plan}`;
    // Edit each uploaded image independently for predictable 1:1 output.
    const results = await Promise.all(images.map((img) => this.edit(instruction, [img])));
    return { images: results.flat(), note: `Rendered with Gemini (${this.model}).` };
  }

  async rebuild({ prompt, image, actions }: RebuildInput): Promise<EngineResult> {
    const instruction = `${prompt}\n\nEdit the image: ${summarizeActions(actions)}.`;
    const images = await this.edit(instruction, [image]);
    return { images, note: `Rebuilt with Gemini (${this.model}).` };
  }
}

// ---- openai ----

class OpenAIEngine implements ImageEngine {
  readonly name = "openai" as const;
  private client: OpenAI;
  private model = process.env.OPENAI_IMAGE_MODEL || "gpt-image-1";

  constructor(apiKey: string) {
    this.client = new OpenAI({ apiKey });
  }

  private async edit(instruction: string, dataUrl: string): Promise<PipelineImage[]> {
    const { mimeType, base64 } = parseDataUrl(dataUrl);
    const buffer = Buffer.from(base64, "base64");
    const ext = mimeType.split("/")[1] || "png";
    const file = await toFile(buffer, `input.${ext}`, { type: mimeType });

    const result = await this.client.images.edit({
      model: this.model,
      image: file,
      prompt: instruction,
    });

    const out: PipelineImage[] = [];
    for (const item of result.data ?? []) {
      if (item.b64_json) {
        out.push({ id: nanoid(8), dataUrl: toDataUrl("image/png", item.b64_json) });
      }
    }
    if (out.length === 0) throw new Error("OpenAI returned no image data.");
    return out;
  }

  async process({ prompt, plan, images }: ProcessInput): Promise<EngineResult> {
    const instruction = `${prompt}\n\n${plan}`;
    const results = await Promise.all(images.map((img) => this.edit(instruction, img)));
    return { images: results.flat(), note: `Rendered with OpenAI (${this.model}).` };
  }

  async rebuild({ prompt, image, actions }: RebuildInput): Promise<EngineResult> {
    const instruction = `${prompt}\n\nEdit the image: ${summarizeActions(actions)}.`;
    const images = await this.edit(instruction, image);
    return { images, note: `Rebuilt with OpenAI (${this.model}).` };
  }
}

// ---- selection ----

const cache = new Map<EngineName, ImageEngine>();
const mock = new MockEngine();

/**
 * Resolve the engine for an agent. Real engines require their API key; without
 * it we fall back to the mock renderer (with a console warning) so the app
 * stays usable end-to-end.
 */
export function getImageEngine(name: EngineName): ImageEngine {
  if (name === "mock") return mock;
  const cached = cache.get(name);
  if (cached) return cached;

  let engine: ImageEngine;
  if (name === "gemini") {
    const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    if (!key) {
      console.warn('Agent uses "gemini" but no GEMINI_API_KEY is set; using mock renderer.');
      return mock;
    }
    engine = new GeminiEngine(key);
  } else if (name === "openai") {
    const key = process.env.OPENAI_API_KEY;
    if (!key) {
      console.warn('Agent uses "openai" but no OPENAI_API_KEY is set; using mock renderer.');
      return mock;
    }
    engine = new OpenAIEngine(key);
  } else {
    return mock;
  }

  cache.set(name, engine);
  return engine;
}
