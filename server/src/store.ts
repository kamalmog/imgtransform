import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Agent } from "./types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "..", "data");
const AGENTS_FILE = path.join(DATA_DIR, "agents.json");

async function readAll(): Promise<Agent[]> {
  try {
    const raw = await fs.readFile(AGENTS_FILE, "utf8");
    const parsed = JSON.parse(raw) as Agent[];
    // Backfill engine on older records persisted before the field existed.
    return parsed.map((a) => ({ ...a, engine: a.engine ?? "mock" }));
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
}

async function writeAll(agents: Agent[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(AGENTS_FILE, JSON.stringify(agents, null, 2), "utf8");
}

export const agentStore = {
  async list(): Promise<Agent[]> {
    return readAll();
  },

  async get(id: string): Promise<Agent | undefined> {
    return (await readAll()).find((a) => a.id === id);
  },

  async getBySlug(slug: string): Promise<Agent | undefined> {
    return (await readAll()).find((a) => a.slug === slug);
  },

  async create(agent: Agent): Promise<Agent> {
    const agents = await readAll();
    agents.push(agent);
    await writeAll(agents);
    return agent;
  },

  async update(id: string, patch: Partial<Agent>): Promise<Agent | undefined> {
    const agents = await readAll();
    const idx = agents.findIndex((a) => a.id === id);
    if (idx === -1) return undefined;
    agents[idx] = { ...agents[idx], ...patch, id, updatedAt: new Date().toISOString() };
    await writeAll(agents);
    return agents[idx];
  },

  async remove(id: string): Promise<boolean> {
    const agents = await readAll();
    const next = agents.filter((a) => a.id !== id);
    if (next.length === agents.length) return false;
    await writeAll(next);
    return true;
  },
};
