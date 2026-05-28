export interface Agent {
  id: string;
  name: string;
  slug: string;
  prompt: string;
  description?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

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
