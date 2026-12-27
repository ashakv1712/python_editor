"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/** A project file: text, bytes, or a link to it. */
export type ProjectFile = string | Uint8Array | { url: string } | { data: Uint8Array; type: string };
export type Files = Record<string, ProjectFile>;
export type Status = "idle" | "loading" | "running" | "live" | "done" | "error" | "stopped";
export type View = "canvas" | "output";
export interface RunError { message: string; line: number | null }

/** Talks to player.html. The iframe is sandboxed, so student code can't reach your site or its logins. */
export function usePlayer(playerSrc = "/player.html") {
  const ref = useRef<HTMLIFrameElement>(null);
  const ready = useRef(false);
  const queued = useRef<unknown>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [view, setView] = useState<View>("canvas");
  const [unread, setUnread] = useState(false);
  const showing = useRef<View>("canvas");
  const [error, setError] = useState<RunError | null>(null);

  const send = useCallback((msg: unknown) => ref.current?.contentWindow?.postMessage(msg, "*"), []);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (!ref.current || e.source !== ref.current.contentWindow || e.data?.source !== "python-player") return;
      if (e.data.type === "ready") {
        ready.current = true;
        if (queued.current) send(queued.current);
        queued.current = null;
      }
      if (e.data.type === "status") setStatus(e.data.status);
      if (e.data.type === "view") {
        showing.current = e.data.view; setView(e.data.view);
        if (e.data.view === "output") setUnread(false);
      }
      if (e.data.type === "ask") ref.current.focus();
      if (e.data.type === "output" && showing.current === "canvas") setUnread(true);
      if (e.data.type === "error") setError({ message: e.data.message, line: e.data.line });
    };
    addEventListener("message", onMessage);
    // The iframe may have finished loading before this ran.
    send({ type: "hello" });
    return () => removeEventListener("message", onMessage);
  }, [send]);

  const run = useCallback((code: string, files: Files = {}, base = "", focus = true) => {
    const msg = { type: "run", code, files, base };
    setError(null);
    setUnread(false);
    setStatus("loading");
    if (ready.current) send(msg); else queued.current = msg;
    if (focus) ref.current?.focus();
  }, [send]);
  const show = useCallback((v: View) => send({ type: "view", view: v }), [send]);
  const stop = useCallback(() => send({ type: "stop" }), [send]);

  const frame = {
    ref,
    sandbox: "allow-scripts",
    allow: "autoplay; accelerometer; gyroscope",
    ...(playerSrc.startsWith("<") ? { srcDoc: playerSrc } : { src: playerSrc }),
  };
  return { frame, run, stop, status, error, view, show, unread };
}
