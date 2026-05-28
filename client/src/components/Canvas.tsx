import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import type { Box, CanvasElement, EditAction } from "../types";

interface Props {
  agentId: string;
  image: string;
  index: number;
  total: number;
  onReplaceImage: (dataUrl: string) => void;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export function Canvas({ agentId, image, index, total, onReplaceImage }: Props) {
  const [elements, setElements] = useState<CanvasElement[]>([]);
  const [actions, setActions] = useState<EditAction[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [rebuilding, setRebuilding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [changeText, setChangeText] = useState("");

  const wrapRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: string; startX: number; startY: number; orig: Box } | null>(
    null,
  );

  const analyze = useCallback(async () => {
    setAnalyzing(true);
    setError(null);
    try {
      const { elements } = await api.analyze(image);
      setElements(elements);
      setActions([]);
      setSelectedId(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setAnalyzing(false);
    }
  }, [image]);

  // Auto-detect elements whenever the canvas image changes.
  useEffect(() => {
    analyze();
  }, [analyze]);

  const selected = elements.find((el) => el.id === selectedId) || null;

  function upsertAction(next: EditAction) {
    setActions((prev) => {
      const others = prev.filter(
        (a) => !(a.elementId === next.elementId && a.type === next.type),
      );
      return [...others, next];
    });
  }

  // ---- drag to move ----
  function onPointerDown(e: React.PointerEvent, el: CanvasElement) {
    setSelectedId(el.id);
    setChangeText("");
    (e.target as Element).setPointerCapture(e.pointerId);
    dragRef.current = { id: el.id, startX: e.clientX, startY: e.clientY, orig: el.box };
  }

  function onPointerMove(e: React.PointerEvent) {
    const drag = dragRef.current;
    const wrap = wrapRef.current;
    if (!drag || !wrap) return;
    const rect = wrap.getBoundingClientRect();
    const dx = (e.clientX - drag.startX) / rect.width;
    const dy = (e.clientY - drag.startY) / rect.height;
    const nextBox: Box = {
      ...drag.orig,
      x: clamp01(drag.orig.x + dx),
      y: clamp01(drag.orig.y + dy),
    };
    setElements((prev) => prev.map((el) => (el.id === drag.id ? { ...el, box: nextBox } : el)));
  }

  function onPointerUp(e: React.PointerEvent) {
    const drag = dragRef.current;
    if (!drag) return;
    (e.target as Element).releasePointerCapture(e.pointerId);
    const el = elements.find((x) => x.id === drag.id);
    if (el && (el.box.x !== drag.orig.x || el.box.y !== drag.orig.y)) {
      upsertAction({ elementId: el.id, label: el.label, type: "move", box: el.box });
    }
    dragRef.current = null;
  }

  function applyChange() {
    if (!selected || !changeText.trim()) return;
    upsertAction({
      elementId: selected.id,
      label: selected.label,
      type: "change",
      instruction: changeText.trim(),
    });
    setChangeText("");
  }

  function deleteElement() {
    if (!selected) return;
    upsertAction({ elementId: selected.id, label: selected.label, type: "delete" });
    setElements((prev) => prev.filter((el) => el.id !== selected.id));
    setSelectedId(null);
  }

  async function rebuild() {
    setRebuilding(true);
    setError(null);
    try {
      const { images } = await api.rebuild({ agentId, image, actions });
      if (images[0]) onReplaceImage(images[0].dataUrl);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRebuilding(false);
    }
  }

  function download() {
    const a = document.createElement("a");
    a.href = image;
    a.download = `imgtransform-${index + 1}.png`;
    a.click();
  }

  return (
    <div className="canvas-block">
      <div className="canvas-toolbar">
        <span className="muted small">
          Canvas {index + 1} / {total}
        </span>
        <div className="spacer" />
        <button className="ghost" onClick={analyze} disabled={analyzing}>
          {analyzing ? "Detecting…" : "Re-detect elements"}
        </button>
        <button className="ghost" onClick={download}>
          ⬇ Download
        </button>
        <button onClick={rebuild} disabled={rebuilding || actions.length === 0}>
          {rebuilding ? "Rebuilding…" : `Rebuild (${actions.length})`}
        </button>
      </div>

      {error && <div className="error">{error}</div>}

      <div className="canvas-stage">
        <div className="canvas-image-wrap" ref={wrapRef}>
          <img src={image} alt="processed" draggable={false} />
          {elements.map((el) => {
            const isSel = el.id === selectedId;
            return (
              <div
                key={el.id}
                className={`bbox ${isSel ? "selected" : ""}`}
                style={{
                  left: `${el.box.x * 100}%`,
                  top: `${el.box.y * 100}%`,
                  width: `${el.box.w * 100}%`,
                  height: `${el.box.h * 100}%`,
                  borderColor: el.color,
                }}
                onPointerDown={(e) => onPointerDown(e, el)}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
              >
                <span className="bbox-label" style={{ background: el.color }}>
                  {el.label}
                </span>
              </div>
            );
          })}
          {analyzing && <div className="canvas-overlay-msg">Detecting elements…</div>}
        </div>

        <div className="canvas-side">
          <h4>Elements ({elements.length})</h4>
          <ul className="element-list">
            {elements.map((el) => (
              <li
                key={el.id}
                className={el.id === selectedId ? "active" : ""}
                onClick={() => {
                  setSelectedId(el.id);
                  setChangeText("");
                }}
              >
                <span className="swatch" style={{ background: el.color }} />
                <span className="ellabel">{el.label}</span>
                <span className="muted tiny">{el.color}</span>
              </li>
            ))}
          </ul>

          {selected && (
            <div className="element-editor">
              <div className="muted small">
                Selected: <strong>{selected.label}</strong>
              </div>
              <p className="tiny muted">Drag the box on the image to move it.</p>
              <div className="change-row">
                <input
                  value={changeText}
                  placeholder="Change to… (e.g. a blue velvet sofa)"
                  onChange={(e) => setChangeText(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && applyChange()}
                />
                <button className="ghost" onClick={applyChange}>
                  Change
                </button>
              </div>
              <button className="ghost danger" onClick={deleteElement}>
                Delete element
              </button>
            </div>
          )}

          {actions.length > 0 && (
            <div className="actions-log">
              <h4>Pending actions</h4>
              <ul>
                {actions.map((a, i) => (
                  <li key={i}>
                    <code>{a.type}</code> {a.label}
                    {a.type === "change" && a.instruction ? ` → ${a.instruction}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
