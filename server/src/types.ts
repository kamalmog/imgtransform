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

/** A normalized bounding box, origin top-left, values 0..1 of image dimensions. */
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
  color: string; // hex, dominant color of the element
}

export type EditActionType = "move" | "change" | "delete";

export interface EditAction {
  elementId: string;
  label: string;
  type: EditActionType;
  /** For "move": the new normalized box. */
  box?: Box;
  /** For "change": free-text instruction of what to change it to. */
  instruction?: string;
}

/** An image carried through the pipeline as a data URL ("data:image/png;base64,...."). */
export interface PipelineImage {
  id: string;
  dataUrl: string;
}
