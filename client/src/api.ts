import type { Agent, CanvasElement, EditAction, PipelineImage } from "./types";

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  listAgents: () => fetch("/api/agents").then(json<Agent[]>),

  getAgent: (idOrSlug: string) =>
    fetch(`/api/agents/${idOrSlug}`).then(json<Agent>),

  createAgent: (data: {
    name: string;
    prompt: string;
    description?: string;
    engine?: import("./types").EngineName;
  }) =>
    fetch("/api/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }).then(json<Agent>),

  updateAgent: (id: string, patch: Partial<Agent>) =>
    fetch(`/api/agents/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    }).then(json<Agent>),

  deleteAgent: (id: string) =>
    fetch(`/api/agents/${id}`, { method: "DELETE" }).then((r) => {
      if (!r.ok) throw new Error("Failed to delete agent");
    }),

  process: (data: { agentId: string; images: string[]; instruction?: string }) =>
    fetch("/api/process", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }).then(json<{ plan: string; images: PipelineImage[]; note: string }>),

  analyze: (image: string) =>
    fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image }),
    }).then(json<{ elements: CanvasElement[] }>),

  rebuild: (data: { agentId: string; image: string; actions: EditAction[] }) =>
    fetch("/api/rebuild", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }).then(json<{ images: PipelineImage[]; note: string }>),
};
