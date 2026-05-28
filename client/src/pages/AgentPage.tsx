import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../api";
import { ENGINE_LABELS, type Agent, type PipelineImage } from "../types";
import { Thumbnails } from "../components/Thumbnails";
import { Canvas } from "../components/Canvas";

const MAX_UPLOADS = 5;

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function AgentPage() {
  const { slug } = useParams();
  const [agent, setAgent] = useState<Agent | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [uploads, setUploads] = useState<string[]>([]);
  const [instruction, setInstruction] = useState("");
  const [processing, setProcessing] = useState(false);
  const [processError, setProcessError] = useState<string | null>(null);
  const [outputs, setOutputs] = useState<PipelineImage[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const [plan, setPlan] = useState<string | null>(null);

  const fileInput = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    if (!slug) return;
    setAgent(null);
    setLoadError(null);
    setUploads([]);
    setOutputs([]);
    setNote(null);
    setPlan(null);
    api
      .getAgent(slug)
      .then(setAgent)
      .catch((e) => setLoadError((e as Error).message));
  }, [slug]);

  async function addFiles(files: FileList | File[]) {
    const imgs = Array.from(files).filter((f) => f.type.startsWith("image/"));
    const room = MAX_UPLOADS - uploads.length;
    const next = await Promise.all(imgs.slice(0, room).map(fileToDataUrl));
    setUploads((prev) => [...prev, ...next].slice(0, MAX_UPLOADS));
  }

  function removeUpload(i: number) {
    setUploads((prev) => prev.filter((_, idx) => idx !== i));
  }

  async function runProcess() {
    if (!agent || uploads.length === 0) return;
    setProcessing(true);
    setProcessError(null);
    try {
      const res = await api.process({
        agentId: agent.id,
        images: uploads,
        instruction: instruction.trim() || undefined,
      });
      setOutputs(res.images);
      setActiveIdx(0);
      setNote(res.note);
      setPlan(res.plan);
    } catch (err) {
      setProcessError((err as Error).message);
    } finally {
      setProcessing(false);
    }
  }

  function replaceActiveImage(dataUrl: string) {
    setOutputs((prev) =>
      prev.map((img, i) => (i === activeIdx ? { ...img, dataUrl } : img)),
    );
  }

  if (loadError) return <div className="page"><div className="error">{loadError}</div></div>;
  if (!agent) return <div className="page"><p className="muted">Loading agent…</p></div>;

  return (
    <div className="page agent-page">
      <header className="agent-header">
        <h1>{agent.name}</h1>
        {agent.description && <p className="subtitle">{agent.description}</p>}
        <span className="engine-tag">{ENGINE_LABELS[agent.engine]}</span>
        {!agent.active && <span className="badge-off">inactive</span>}
      </header>

      {/* Upload strip — thumbnails at the very top */}
      <section className="card">
        <div className="row-between">
          <h2>Upload images ({uploads.length}/{MAX_UPLOADS})</h2>
          <div>
            <button
              className="ghost"
              onClick={() => fileInput.current?.click()}
              disabled={uploads.length >= MAX_UPLOADS}
            >
              + Add images
            </button>
            <button onClick={runProcess} disabled={processing || uploads.length === 0}>
              {processing ? "Processing…" : "Send to AI"}
            </button>
          </div>
        </div>

        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => e.target.files && addFiles(e.target.files)}
        />

        <div
          className={`dropzone ${dragOver ? "over" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (e.dataTransfer.files) addFiles(e.dataTransfer.files);
          }}
        >
          {uploads.length === 0 ? (
            <span className="muted">Drag & drop up to {MAX_UPLOADS} images, or click “Add images”.</span>
          ) : (
            <Thumbnails images={uploads} onRemove={removeUpload} />
          )}
        </div>

        <label className="instruction-field">
          Optional instruction for this run
          <input
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            placeholder="Anything specific for these images (added to the agent's prompt)"
          />
        </label>
        {processError && <div className="error">{processError}</div>}
      </section>

      {/* Output selector */}
      {outputs.length > 0 && (
        <section className="card">
          <h2>AI output</h2>
          {note && <div className="note">{note}</div>}
          {outputs.length > 1 && (
            <div className="output-tabs">
              {outputs.map((_, i) => (
                <button
                  key={i}
                  className={i === activeIdx ? "tab active" : "tab"}
                  onClick={() => setActiveIdx(i)}
                >
                  Result {i + 1}
                </button>
              ))}
            </div>
          )}

          {/* Smart canvas for the active output */}
          {outputs[activeIdx] && (
            <Canvas
              key={outputs[activeIdx].id}
              agentId={agent.id}
              image={outputs[activeIdx].dataUrl}
              index={activeIdx}
              total={outputs.length}
              onReplaceImage={replaceActiveImage}
            />
          )}

          {plan && (
            <details className="prompt-peek">
              <summary>AI processing plan</summary>
              <pre>{plan}</pre>
            </details>
          )}
        </section>
      )}
    </div>
  );
}
