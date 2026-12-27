"use client";
import type { User } from "@supabase/supabase-js";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { supabase } from "@/lib/supabase-live";
import type { Files, ProjectFile } from "../usePlayer";
import s from "../studio.module.css";

const REOPEN = "share-open";
const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", ttf: "font/ttf", otf: "font/otf" };

/** Uploads any files that only exist in this browser, and returns every file as a link. */
async function uploadFiles(user: User, files: Files) {
  const bucket = supabase().storage.from("project-files");
  const out: Record<string, { url: string }> = {};
  for (const [path, f] of Object.entries(files)) {
    if (typeof f === "object" && "url" in f) { out[path] = { url: f.url }; continue; }
    const file = f as Exclude<ProjectFile, { url: string }>;
    const data = typeof file === "string" || file instanceof Uint8Array ? file : file.data;
    const contentType = TYPES[path.split(".").pop()!.toLowerCase()] ?? "text/plain";
    const key = `${user.id}/${crypto.randomUUID()}-${path.split("/").pop()}`;
    const { error } = await bucket.upload(key, new Blob([data as BlobPart], { type: contentType }), { contentType });
    if (error) throw new Error(`${path.split("/").pop()} didn't upload. Try again.`);
    out[path] = { url: bucket.getPublicUrl(key).data.publicUrl };
  }
  return out;
}

interface Props {
  open: boolean; setOpen: (v: boolean) => void; id?: string; title: string; code: string; files: Files;
  keepDraft: () => Promise<void>; onSaved: (title: string, files: Files) => Promise<void>;
  /** Stay on this page after making links (live sessions). */
  stay: boolean;
}

export function ShareDialog({ open, setOpen, id: startId, title, code, files, keepDraft, onSaved, stay }: Props) {
  const box = useRef<HTMLDialogElement>(null);
  const field = useId();
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [id, setId] = useState<string | null>(null);
  const [name, setName] = useState(startId || stay ? title : "");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState("");

  // Come back to this box after signing in with Google, or after the first save.
  useEffect(() => {
    const t = setTimeout(() => {
      if (sessionStorage.getItem(REOPEN) !== location.pathname) return;
      sessionStorage.removeItem(REOPEN);
      setOpen(true);
    });
    return () => clearTimeout(t);
  }, [setOpen]);

  useEffect(() => {
    const d = box.current!;
    if (!open) { if (d.open) d.close(); return; }
    if (!d.open) d.showModal();
    let gone = false;
    const { data } = supabase().auth.onAuthStateChange((_event, session) => { if (!gone) setUser(session?.user ?? null); });
    return () => { gone = true; data.subscription.unsubscribe(); };
  }, [open]);

  // Only the owner updates a project. Anyone else gets their own copy.
  const userId = user?.id;
  useEffect(() => {
    if (!open || !userId || !startId) return;
    let gone = false;
    void supabase().rpc("project_get", { p_id: startId }).then(({ data }) => { if (!gone && data?.mine) setId(startId); });
    return () => { gone = true; };
  }, [open, userId, startId]);

  async function signIn() {
    setProblem("");
    try {
      await keepDraft();
      sessionStorage.setItem(REOPEN, location.pathname);
      const { error } = await supabase().auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname } });
      if (error) throw error;
    } catch { sessionStorage.removeItem(REOPEN); setProblem("Google sign-in didn't open. Try again."); }
  }

  async function save() {
    if (!name.trim()) { setProblem("Give the project a name first."); return; }
    setBusy(true); setProblem(""); setNote("");
    try {
      const links = await uploadFiles(user!, files);
      const { data, error } = await supabase().rpc("project_save", { p_id: id, p_title: name.trim(), p_code: code, p_files: links });
      if (error) throw new Error(error.message.startsWith("Only teachers") ? "Only teachers can create project links on this site." : "It didn't save. Check your connection and try again.");
      await onSaved(name.trim(), links);
      if (!stay && data !== startId) {
        sessionStorage.setItem(REOPEN, "/ide/" + data);
        location.assign(location.origin + "/ide/" + data);
        return;
      }
      setId(data); setNote("Saved. Your links show the latest version.");
    } catch (e) { setProblem((e as Error).message); }
    setBusy(false);
  }

  return (
    <dialog ref={box} className={s.dialog} onClose={() => setOpen(false)} aria-labelledby={field + "h"}>
      <h2 id={field + "h"}>Share this project</h2>
      {user === undefined && <p>One moment…</p>}
      {user === null && <>
        <p>Sign in to save the project and get its links. Anyone can open the links without signing in.</p>
        <button type="button" className={s.run} onClick={signIn}>Continue with Google</button>
      </>}
      {user && <>
        <label htmlFor={field}>Project name</label>
        <div className={s.dialogRow}>
          <input id={field} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="Pong game" />
          <button type="button" className={s.run} disabled={busy} onClick={save}>{busy ? "Saving…" : id ? "Save changes" : "Create links"}</button>
        </div>
        {!id && <p>Anyone with the links can see the project and its code.</p>}
        {id && <>
          <CopyRow label="App link" path={"/view/" + id} />
          <CopyRow label="Code link" path={"/ide/" + id} />
          <p>The links stay the same when you save changes.</p>
        </>}
      </>}
      {note && <p role="status">{note}</p>}
      {problem && <p className={s.problem} role="alert">{problem}</p>}
      <div className={s.dialogEnd}>{user ? <Link href="/projects">My projects</Link> : <span />}<button type="button" onClick={() => setOpen(false)}>Close</button></div>
    </dialog>
  );
}

function CopyRow({ label, path }: { label: string; path: string }) {
  const field = useId();
  const [copied, setCopied] = useState(false);
  const url = location.origin + path;
  return <>
    <label htmlFor={field}>{label}</label>
    <div className={s.dialogRow}>
      <input id={field} readOnly value={url} onFocus={(e) => e.target.select()} />
      <button type="button" aria-label={`Copy ${label.toLowerCase()}`} onClick={async () => {
        try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { document.getElementById(field)?.focus(); }
      }}>{copied ? "Copied" : "Copy"}</button>
    </div>
  </>;
}
