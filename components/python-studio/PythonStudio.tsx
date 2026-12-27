"use client";
/** The full editor: Assets and Library on the left, code in the middle, the running project on the right. */
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { strToU8, zipSync } from "fflate";
import { AssetsPanel } from "./AssetsPanel";
import { CodeEditor, type EditorHandle } from "./CodeEditor";
import { type Doc, runnable } from "./docs";
import { LibraryPanel } from "./LibraryPanel";
import type { LiveConnection } from "./live/LiveConnection";
import { startLive } from "./live/start";
import { ShareDialog } from "./share/ShareDialog";
import { clearDraft, loadDraft, saveDraft } from "./storage";
import { type Files, usePlayer } from "./usePlayer";
import { ViewTabs } from "./ViewTabs";
import s from "./studio.module.css";

export interface PythonStudioProps {
  title: string;
  code: string;
  files?: Files;
  /** Folder that other files are loaded from, ending in "/". */
  base?: string;
  /** Give each project its own key to keep unsaved changes in the visitor's browser. */
  draftKey?: string;
  /** Shows a Save button. */
  onSave?: (project: { code: string; files: Files }) => Promise<void>;
  /** Uploads an asset to your storage and returns its link. */
  onUploadAsset?: (file: File) => Promise<string>;
  playerSrc?: string;
  /** Shows a Live share button. Needs the Supabase setup in the README. */
  liveShare?: boolean;
  /** Shows a Share button that makes project links. id is the project being edited, if it already has links. */
  share?: { id?: string };
  /** Used by the live session page. */
  live?: { connection: LiveConnection; readOnly: boolean; note: string; header: ReactNode };
}
const small = () => matchMedia("(max-width: 860px)").matches;
type Panel = "assets" | "library" | null;

/** What the Library's Insert button adds: the one line (or function) that shows the command. */
function snippet(d: Doc) {
  const lines = d.example.split("\n"), short = d.name.split(".").pop()!;
  const def = lines.findIndex((l) => l.startsWith(`def ${short}(`));
  if (def >= 0) {
    let end = def + 1;
    while (end < lines.length && (/^\s/.test(lines[end]) || !lines[end])) end++;
    return lines.slice(def, end).join("\n").trimEnd();
  }
  const word = new RegExp(`\\b${short}\\b`);
  return (lines.find((l) => word.test(l)) ?? d.example).trim();
}

async function fetchBytes(url: string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(String(r.status));
  return new Uint8Array(await r.arrayBuffer());
}

export function PythonStudio({ title: startTitle, code: startCode, files: startFiles, base, draftKey, onSave, onUploadAsset, playerSrc, liveShare, live, share }: PythonStudioProps) {
  const [title, setTitle] = useState(startTitle);
  const [original, setOriginal] = useState<{ code: string; files: Files }>({ code: startCode, files: startFiles ?? {} });
  const [sharing, setSharing] = useState(false);
  const [code, setCode] = useState(startCode);
  const [files, setFiles] = useState<Files>(startFiles ?? {});
  const [panel, setPanel] = useState<Panel>("library");
  const [trying, setTrying] = useState<Doc | null>(null);
  const [note, setNote] = useState("");
  const [loaded, setLoaded] = useState(!draftKey);
  const editor = useRef<EditorHandle>(null);
  const preview = useRef<HTMLDivElement>(null);
  const player = usePlayer(playerSrc);
  const { run } = player;
  const turtle = /^\s*(import|from)\s+.*\bturtle\b/m.test(code);
  const changed = code !== original.code || Object.keys(files).join() !== Object.keys(original.files).join();

  // Open the draft if there is one, then run once.
  const first = useRef(true);
  useEffect(() => {
    if (!first.current) return;
    first.current = false;
    (async () => {
      const d = draftKey ? await loadDraft(draftKey) : null;
      if (small()) setPanel(null);
      if (d) { setCode(d.code); setFiles(d.files); }
      setLoaded(true);
      run(d?.code ?? startCode, d?.files ?? startFiles, base, false);
    })();
  }, [draftKey, run, startCode, startFiles, base]);
  useEffect(() => {
    if (!draftKey || !loaded) return;
    if (!changed) { void clearDraft(draftKey); return; }
    const t = setTimeout(() => saveDraft(draftKey, { code, files }), 500);
    return () => clearTimeout(t);
  }, [draftKey, loaded, changed, code, files]);

  const runMine = useCallback((focus = true) => { setTrying(null); run(code, files, base, focus); }, [run, code, files, base]);
  const tryDoc = (d: Doc) => { setTrying(d); run(runnable(d), { ...SAMPLES, ...files }, base, d.example.includes("key") || d.example.includes("mouse")); if (small()) setPanel(null); };
  const insert = (text: string) => { editor.current?.insert(text); if (small()) setPanel(null); };

  async function download() {
    setNote("Preparing…");
    const out: Record<string, Uint8Array> = { "main.py": strToU8(code) };
    const failed: string[] = [];
    for (const [path, f] of Object.entries(files)) {
      try {
        out[path] = typeof f === "string" ? strToU8(f) : f instanceof Uint8Array ? f : "data" in f ? f.data
          : await fetchBytes(f.url);
      } catch { failed.push(path); }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([zipSync(out) as BlobPart], { type: "application/zip" }));
    a.download = (title.replace(/[^\w\-]+/g, "-").toLowerCase() || "project") + ".zip";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    setNote(failed.length ? `Downloaded without ${failed.join(", ")}` : "Downloaded");
  }
  async function save() {
    setNote("Saving…");
    try { await onSave!({ code, files }); if (draftKey) await clearDraft(draftKey); setNote("Saved"); } catch { setNote("Couldn't save. Try again."); }
  }
  function reset() {
    if (!confirm("Throw away your changes and go back to the original?")) return;
    setCode(original.code); setFiles(original.files); setTrying(null); if (draftKey) clearDraft(draftKey);
    run(original.code, original.files, base);
  }

  const on = player.status === "loading" || player.status === "running" || player.status === "live";
  const toggle = (p: Panel) => setPanel((now) => (now === p ? null : p));
  return (
    <div className={s.studio} data-panel={panel ?? "none"}>
      <header className={s.bar}>
        <h1>{title}</h1>
        <button type="button" className={s.run} onClick={() => runMine()} title="Ctrl + Enter">▶ Run</button>
        <button type="button" onClick={player.stop} disabled={!on}>Stop</button>
        <span className={s.note} role="status">{note || live?.note}</span>
        {live?.header}
        {liveShare && !live && <button type="button" onClick={() => startLive({ title, code })}>Live share</button>}
        {changed && !live && <button type="button" onClick={reset}>Reset</button>}
        <button type="button" onClick={download}>Download</button>
        {share && !live?.readOnly && <button type="button" onClick={() => setSharing(true)}>Share</button>}
        {onSave && <button type="button" onClick={save}>Save</button>}
      </header>
      <nav className={s.rail} aria-label="Tools">
        <button type="button" aria-pressed={panel === "assets"} onClick={() => toggle("assets")}><AssetsIcon />Assets</button>
        <button type="button" aria-pressed={panel === "library"} onClick={() => toggle("library")}><LibraryIcon />Library</button>
      </nav>
      {panel && (
        <aside className={s.panel} aria-label={panel === "assets" ? "Assets" : "Library"}>
          <div className={s.panelHead}><h2>{panel === "assets" ? "Assets" : "Library"}</h2>
            <button type="button" onClick={() => setPanel(null)} aria-label="Close panel">✕</button></div>
          {panel === "assets"
            ? <AssetsPanel files={files} turtle={turtle} onChange={setFiles} onInsert={insert} onUpload={onUploadAsset} onlyMe={!!live} />
            : <LibraryPanel start={turtle ? "turtle" : "p5"} onTry={tryDoc} onInsert={(d) => insert(snippet(d))} />}
        </aside>
      )}
      <main className={s.code}>
        {loaded && <CodeEditor ref={editor} value={code} onChange={setCode} onRun={() => runMine(false)} live={live?.connection} readOnly={live?.readOnly} errorLine={trying ? null : player.error?.line ?? null} className={s.editor} />}
      </main>
      <section className={s.preview} ref={preview} aria-label="Preview">
        <div className={s.previewBar}><ViewTabs {...player} /></div>
        {trying && <div className={s.trying}><span>Example: <code>{trying.use}</code></span><button type="button" onClick={() => runMine()}>Back to my code</button></div>}
        <iframe {...player.frame} title={`${title} preview`} className={s.frame} />
      </section>
      {share && <ShareDialog open={sharing} setOpen={setSharing} id={share.id} title={title} code={code} files={files}
        keepDraft={async () => { if (draftKey) await saveDraft(draftKey, { code, files }); }}
        onSaved={async (name, saved) => { setOriginal({ code, files: saved }); setFiles(saved); if (draftKey) await clearDraft(draftKey); if (share.id) setTitle(name); }}
        stay={!!live} />}
    </div>
  );
}

const AssetsIcon = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5" /><circle cx="15.5" cy="9" r="1.5" /></svg>;
const LibraryIcon = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h5a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H5zM19 4h-5a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h5z" /></svg>;

/** Stand-ins so Library examples that need a picture or sound still run. */
const SAMPLES: Files = {
  "assets/cat.png": { url: "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><path d="M14 8l14 14h24L66 8v38a26 24 0 0 1-52 0z" fill="#e8883a"/><circle cx="30" cy="42" r="4"/><circle cx="50" cy="42" r="4"/><path d="M36 52h8l-4 5z" fill="#7a2f1a"/></svg>') },
  "assets/pop.wav": { url: pop() },
};
function pop() {
  const n = 1200, b = new Uint8Array(44 + n), v = new DataView(b.buffer);
  const w = (o: number, t: string) => [...t].forEach((c, i) => (b[o + i] = c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + n, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, "data"); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) b[44 + i] = 128 + 100 * Math.sin((i * i) / 9000 + i / 3) * (1 - i / n);
  return "data:audio/wav;base64," + btoa(String.fromCharCode(...b));
}
