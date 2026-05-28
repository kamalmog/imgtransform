export type EngineName = "mock" | "gemini" | "openai";

export interface Agent {
  id: string;
  name: string;
  slug: string;
  prompt: string;
  description?: string;
  engine: EngineName;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export const ENGINE_LABELS: Record<EngineName, string> = {
  mock: "Mock (passthrough)",
  gemini: "Gemini 2.5 Flash Image",
  openai: "OpenAI gpt-image-1",
};

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CanvasElement {
  id: string;
  label: string;
  box: Box;
  color: string;
}

export type EditActionType = "move" | "change" | "delete";

export interface EditAction {
  elementId: string;
  label: string;
  type: EditActionType;
  box?: Box;
  instruction?: string;
}

export interface PipelineImage {
  id: string;
  dataUrl: string;
}
