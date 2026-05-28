import { Router } from "express";
import { agentStore } from "../store.js";
import { planEdits, analyzeImage } from "../services/claude.js";
import { getImageEngine } from "../services/imageEngine.js";
import type { EditAction } from "../types.js";

export const processRouter = Router();

function isDataUrl(v: unknown): v is string {
  return typeof v === "string" && /^data:image\/[a-z+]+;base64,/.test(v);
}

/** Run an agent over uploaded images: Claude plans the edits, engine renders. */
processRouter.post("/process", async (req, res) => {
  try {
    const { agentId, images, instruction } = req.body ?? {};
    const agent =
      (await agentStore.get(agentId)) ?? (await agentStore.getBySlug(agentId));
    if (!agent) return res.status(404).json({ error: "Agent not found" });

    if (!Array.isArray(images) || images.length === 0) {
      return res.status(400).json({ error: "Provide 1-5 images" });
    }
    if (images.length > 5) return res.status(400).json({ error: "Max 5 images" });
    if (!images.every(isDataUrl)) {
      return res.status(400).json({ error: "Images must be base64 data URLs" });
    }

    const plan = await planEdits(agent.prompt, images, instruction);
    const result = await getImageEngine(agent.engine).process({
      prompt: agent.prompt,
      plan,
      images,
    });
    res.json({ plan, ...result });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/** The canvas AI: detect elements, boxes, and colors in a processed image. */
processRouter.post("/analyze", async (req, res) => {
  try {
    const { image } = req.body ?? {};
    if (!isDataUrl(image)) {
      return res.status(400).json({ error: "image must be a base64 data URL" });
    }
    const elements = await analyzeImage(image);
    res.json({ elements });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/** Rebuild: take a generated image + captured canvas actions and re-render. */
processRouter.post("/rebuild", async (req, res) => {
  try {
    const { agentId, image, actions } = req.body ?? {};
    const agent =
      (await agentStore.get(agentId)) ?? (await agentStore.getBySlug(agentId));
    if (!agent) return res.status(404).json({ error: "Agent not found" });
    if (!isDataUrl(image)) {
      return res.status(400).json({ error: "image must be a base64 data URL" });
    }
    const safeActions: EditAction[] = Array.isArray(actions) ? actions : [];
    const result = await getImageEngine(agent.engine).rebuild({
      prompt: agent.prompt,
      image,
      actions: safeActions,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});
