import { useEffect, useState, useCallback } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { api } from "./api";
import type { Agent } from "./types";

export function App() {
  const [agents, setAgents] = useState<Agent[]>([]);

  const refresh = useCallback(() => {
    api.listAgents().then(setAgents).catch(() => setAgents([]));
  }, []);

  useEffect(refresh, [refresh]);

  // Let child pages trigger a sidebar refresh after creating/deleting agents.
  useEffect(() => {
    const handler = () => refresh();
    window.addEventListener("agents:changed", handler);
    return () => window.removeEventListener("agents:changed", handler);
  }, [refresh]);

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">imgtransform</div>
        <nav>
          <NavLink to="/admin" className="nav-link">
            ⚙ Admin Control Pane
          </NavLink>
          <div className="nav-section">Agents</div>
          {agents.length === 0 && <div className="nav-empty">No agents yet</div>}
          {agents.map((a) => (
            <NavLink
              key={a.id}
              to={`/agent/${a.slug}`}
              className="nav-link agent-link"
              title={a.description || a.name}
            >
              <span className={`dot ${a.active ? "on" : "off"}`} />
              {a.name}
            </NavLink>
          ))}
        </nav>
      </aside>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
