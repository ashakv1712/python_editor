"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Files, ProjectFile } from "./usePlayer";
import s from "./studio.module.css";

const ACCEPT = ".png,.jpg,.jpeg,.gif,.webp,.svg,.mp3,.wav,.ogg,.ttf,.otf,.txt,.csv,.json,.py";
const MAX_MB = 10;
const ext = (p: string) => p.split(".").pop()!.toLowerCase();
export const kindOf = (p: string) =>
  /^(png|jpe?g|gif|webp|svg)$/.test(ext(p)) ? "image" : /^(mp3|wav|ogg)$/.test(ext(p)) ? "sound" : /^(ttf|otf)$/.test(ext(p)) ? "font" : ext(p) === "py" ? "code" : "text";

/** The line of code that uses an asset. */
export function lineFor(path: string, turtle: boolean) {
  const name = path.split("/").pop()!.replace(/\.\w+$/, "");
  switch (kindOf(path)) {
    case "image": return turtle ? `turtle.addshape("${path}")` : `loadImage("${path}", "${name}")`;
    case "sound": return `loadSound("${path}", "${name}")`;
    case "font": return `loadFont("${path}", "${name}")`;
    case "code": return `import ${name}`;
    default: return `${name.replace(/\W/g, "_")} = open("${path}").read()`;
  }
}

interface Props {
  files: Files; turtle: boolean;
  onChange: (next: (f: Files) => Files) => void;
  onInsert: (line: string) => void;
  /** Send the file to your own storage and return its public link. Without this, files stay in the browser. */
  onUpload?: (file: File) => Promise<string>;
  /** In a live session, files aren't shared. */
  onlyMe?: boolean;
}

export function AssetsPanel({ files, turtle, onChange, onInsert, onUpload, onlyMe }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function add(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true); setProblem("");
    const issues: string[] = [];
    for (const file of Array.from(list)) {
      const clean = file.name.replace(/[^\w.\-]+/g, "_").replace(/_+(?=\.\w+$)/, "");
      if (!ACCEPT.split(",").includes("." + ext(clean))) { issues.push(`${file.name} isn't a type you can use here.`); continue; }
      if (file.size > MAX_MB * 1048576) { issues.push(`${file.name} is over ${MAX_MB} MB.`); continue; }
      const path = kindOf(clean) === "code" ? clean : "assets/" + clean;
      if (path === "main.py") { issues.push("Rename main.py first. That name is used by your own code."); continue; }
      try {
        const saved: ProjectFile = onUpload ? { url: await onUpload(file) } : { data: new Uint8Array(await file.arrayBuffer()), type: file.type };
        onChange((f) => ({ ...f, [path]: saved }));
      } catch { issues.push(`${file.name} didn't upload. Try again.`); }
    }
    setBusy(false); setProblem(issues.join(" "));
    if (input.current) input.current.value = "";
  }

  const paths = Object.keys(files).sort();
  return (
    <div className={s.scroll} data-over={over}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}>
      <input ref={input} type="file" multiple hidden accept={ACCEPT} onChange={(e) => add(e.target.files)} />
      <button type="button" className={s.drop} disabled={busy} onClick={() => input.current?.click()}>
        <strong>{busy ? "Adding…" : "Upload files"}</strong>
        <span>or drop them here. Pictures, sounds, fonts and text, up to {MAX_MB} MB each.</span>
      </button>
      {onlyMe && <p className={s.hint}>Files you add here stay on your screen. The other person needs to add the same file too.</p>}
      {problem && <p className={s.problem} role="alert">{problem}</p>}
      {paths.map((p) => (
        <div key={p} className={s.asset}>
          <Thumb path={p} file={files[p]} />
          <code title={p}>{p.replace(/^assets\//, "")}</code>
          <button type="button" onClick={() => onInsert(lineFor(p, turtle))} aria-label={`Use ${p} in the code`}>Use</button>
          <button type="button" aria-label={`Delete ${p}`} onClick={() => onChange((f) => { const n = { ...f }; delete n[p]; return n; })}>✕</button>
        </div>
      ))}
      {!paths.length && <p className={s.hint}>Nothing here yet. Press Use next to an uploaded file to add its line of code.</p>}
    </div>
  );
}

function Thumb({ path, file }: { path: string; file: ProjectFile }) {
  const url = useMemo(() => {
    if (kindOf(path) !== "image" || typeof file === "string") return null;
    if ("url" in file) return file.url;
    const [data, type] = file instanceof Uint8Array ? [file, ""] : [file.data, file.type];
    return URL.createObjectURL(new Blob([data as BlobPart], { type }));
  }, [path, file]);
  useEffect(() => () => { if (url?.startsWith("blob:")) URL.revokeObjectURL(url); }, [url]);
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img className={s.thumb} src={url} alt="" /> : <span className={s.thumb}>{ext(path)}</span>;
}
