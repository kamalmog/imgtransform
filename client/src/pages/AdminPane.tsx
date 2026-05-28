import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { ENGINE_LABELS, type Agent, type EngineName } from "../types";

const PROMPT_PLACEHOLDER = `e.g. You are an architectural visualization assistant. When given photos of
buildings or interiors, correct perspective and lighting, remove clutter, and
produce clean presentation-ready renders. Preserve structural proportions.`;

const ENGINES: EngineName[] = ["mock", "gemini", "openai"];

export function AdminPane() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [prompt, setPrompt] = useState("");
  const [engine, setEngine] = useState<EngineName>("gemini");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => api.listAgents().then(setAgents).catch(() => {});
  useEffect(() => {
    load();
  }, []);

  const notifyChange = () => window.dispatchEvent(new Event("agents:changed"));

  async function createAgent(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !prompt.trim()) {
      setError("Name and prompt are required.");
      return;
    }
    setBusy(true);
    try {
      await api.createAgent({
        name,
        prompt,
        description: description || undefined,
        engine,
      });
      setName("");
      setDescription("");
      setPrompt("");
      setEngine("gemini");
      await load();
      notifyChange();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(a: Agent) {
    await api.updateAgent(a.id, { active: !a.active });
    await load();
    notifyChange();
  }

  async function changeEngine(a: Agent, next: EngineName) {
    await api.updateAgent(a.id, { engine: next });
    await load();
    notifyChange();
  }

  async function remove(a: Agent) {
    if (!confirm(`Delete agent "${a.name}"?`)) return;
    await api.deleteAgent(a.id);
    await load();
    notifyChange();
  }

  return (
    <div className="page">
      <h1>Admin Control Pane</h1>
      <p className="subtitle">
        Create AI agents with a preseeded prompt. Each active agent gets its own
        product pane built from the shared Command Center template.
      </p>

      <div className="admin-grid">
        <form className="card" onSubmit={createAgent}>
          <h2>New agent</h2>
          <label>
            Agent name
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Architecture Cleanup"
            />
          </label>
          <label>
            Short description (optional)
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Perspective + clutter correction for building photos"
            />
          </label>
          <label>
            Preseeded prompt
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={7}
              placeholder={PROMPT_PLACEHOLDER}
            />
          </label>
          <label>
            Image engine
            <select value={engine} onChange={(e) => setEngine(e.target.value as EngineName)}>
              {ENGINES.map((e) => (
                <option key={e} value={e}>
                  {ENGINE_LABELS[e]}
                </option>
              ))}
            </select>
          </label>
          {error && <div className="error">{error}</div>}
          <button type="submit" disabled={busy}>
            {busy ? "Creating…" : "Create agent"}
          </button>
        </form>

        <div className="card">
          <h2>Agents ({agents.length})</h2>
          {agents.length === 0 && <p className="muted">No agents yet. Create one →</p>}
          <ul className="agent-list">
            {agents.map((a) => (
              <li key={a.id}>
                <div className="agent-row">
                  <div>
                    <strong>{a.name}</strong>
                    {a.description && <div className="muted small">{a.description}</div>}
                    <div className="muted small">
                      /{a.slug} · <span className="engine-tag">{ENGINE_LABELS[a.engine]}</span>
                    </div>
                  </div>
                  <div className="agent-actions">
                    <select
                      className="engine-select"
                      value={a.engine}
                      onChange={(e) => changeEngine(a, e.target.value as EngineName)}
                      title="Image engine"
                    >
                      {ENGINES.map((eng) => (
                        <option key={eng} value={eng}>
                          {ENGINE_LABELS[eng]}
                        </option>
                      ))}
                    </select>
                    <Link className="btn-link" to={`/agent/${a.slug}`}>
                      Open
                    </Link>
                    <button className="ghost" onClick={() => toggleActive(a)}>
                      {a.active ? "Deactivate" : "Activate"}
                    </button>
                    <button className="ghost danger" onClick={() => remove(a)}>
                      Delete
                    </button>
                  </div>
                </div>
                <details className="prompt-peek">
                  <summary>Prompt</summary>
                  <pre>{a.prompt}</pre>
                </details>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
