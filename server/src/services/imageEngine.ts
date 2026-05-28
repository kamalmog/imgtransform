import { nanoid } from "nanoid";
import type { EditAction, PipelineImage } from "../types.js";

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
 * Pluggable image rendering backend. Phase 1 ships only the mock engine; real
 * engines (Gemini, OpenAI, etc.) implement this same interface and are selected
 * via the IMAGE_ENGINE env var.
 */
export interface ImageEngine {
  readonly name: string;
  process(input: ProcessInput): Promise<EngineResult>;
  rebuild(input: RebuildInput): Promise<EngineResult>;
}

/**
 * Mock engine: passes images through unchanged so the full UI/data flow works
 * without a paid rendering backend. The `note` explains what a real engine
 * would have rendered, so the pipeline stays honest.
 */
class MockEngine implements ImageEngine {
  readonly name = "mock";

  async process({ images, plan }: ProcessInput): Promise<EngineResult> {
    return {
      images: images.map((dataUrl) => ({ id: nanoid(8), dataUrl })),
      note:
        "Mock renderer: returning the originals unchanged. A real engine would " +
        `apply this plan:\n${plan || "(no plan)"}`,
    };
  }

  async rebuild({ image, actions }: RebuildInput): Promise<EngineResult> {
    const summary = actions.length
      ? actions
          .map((a) => {
            if (a.type === "move") return `move "${a.label}"`;
            if (a.type === "change") return `change "${a.label}" -> ${a.instruction ?? "?"}`;
            return `delete "${a.label}"`;
          })
          .join("; ")
      : "no actions";
    return {
      images: [{ id: nanoid(8), dataUrl: image }],
      note: `Mock renderer: returning the source image. A real engine would apply: ${summary}.`,
    };
  }
}

let engine: ImageEngine | null = null;

export function getImageEngine(): ImageEngine {
  if (engine) return engine;
  const choice = (process.env.IMAGE_ENGINE || "mock").toLowerCase();
  switch (choice) {
    case "mock":
      engine = new MockEngine();
      break;
    default:
      // Real engines plug in here. Until one is wired, fall back to mock.
      console.warn(`IMAGE_ENGINE="${choice}" not implemented yet; using mock renderer.`);
      engine = new MockEngine();
  }
  return engine;
}
