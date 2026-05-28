import { Router } from "express";
import { nanoid } from "nanoid";
import { agentStore } from "../store.js";
import type { Agent, EngineName } from "../types.js";

const ENGINES: EngineName[] = ["mock", "gemini", "openai"];
const isEngine = (v: unknown): v is EngineName => ENGINES.includes(v as EngineName);

export const agentsRouter = Router();

function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

agentsRouter.get("/", async (_req, res) => {
  res.json(await agentStore.list());
});

agentsRouter.get("/:id", async (req, res) => {
  const agent =
    (await agentStore.get(req.params.id)) ?? (await agentStore.getBySlug(req.params.id));
  if (!agent) return res.status(404).json({ error: "Agent not found" });
  res.json(agent);
});

agentsRouter.post("/", async (req, res) => {
  const { name, prompt, description, engine } = req.body ?? {};
  if (!name || typeof name !== "string") {
    return res.status(400).json({ error: "name is required" });
  }
  if (!prompt || typeof prompt !== "string") {
    return res.status(400).json({ error: "prompt is required" });
  }
  if (engine !== undefined && !isEngine(engine)) {
    return res.status(400).json({ error: `engine must be one of ${ENGINES.join(", ")}` });
  }

  let slug = slugify(name);
  if (!slug) slug = nanoid(6);
  if (await agentStore.getBySlug(slug)) slug = `${slug}-${nanoid(4)}`;

  const now = new Date().toISOString();
  const agent: Agent = {
    id: nanoid(10),
    name: name.trim(),
    slug,
    prompt: prompt.trim(),
    description: typeof description === "string" ? description.trim() : undefined,
    engine: isEngine(engine) ? engine : "mock",
    active: true,
    createdAt: now,
    updatedAt: now,
  };
  res.status(201).json(await agentStore.create(agent));
});

agentsRouter.patch("/:id", async (req, res) => {
  const { name, prompt, description, active, engine } = req.body ?? {};
  if (engine !== undefined && !isEngine(engine)) {
    return res.status(400).json({ error: `engine must be one of ${ENGINES.join(", ")}` });
  }
  const patch: Partial<Agent> = {};
  if (typeof name === "string") patch.name = name.trim();
  if (typeof prompt === "string") patch.prompt = prompt.trim();
  if (typeof description === "string") patch.description = description.trim();
  if (typeof active === "boolean") patch.active = active;
  if (isEngine(engine)) patch.engine = engine;

  const updated = await agentStore.update(req.params.id, patch);
  if (!updated) return res.status(404).json({ error: "Agent not found" });
  res.json(updated);
});

agentsRouter.delete("/:id", async (req, res) => {
  const ok = await agentStore.remove(req.params.id);
  if (!ok) return res.status(404).json({ error: "Agent not found" });
  res.status(204).end();
});
