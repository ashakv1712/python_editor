"use client";
import type { User } from "@supabase/supabase-js";
import { useEffect, useState, useSyncExternalStore } from "react";
import { supabase } from "@/lib/supabase-live";
import { PythonStudio } from "../PythonStudio";
import s from "../studio.module.css";
import { LiveConnection } from "./LiveConnection";
import { firstName, Message, SignIn } from "./SignIn";

export function LiveRoom({ id }: { id: string }) {
  return <SignIn why="Sign in to join the live session">{(user) => <Connect key={id + user.id} id={id} user={user} />}</SignIn>;
}

function Connect({ id, user }: { id: string; user: User }) {
  const [live, setLive] = useState<LiveConnection | null>(null);
  const name = firstName(user);
  useEffect(() => {
    let c: LiveConnection | null = null;
    const t = setTimeout(() => { c = new LiveConnection(supabase(), id, name); setLive(c); void c.open(); });
    return () => { clearTimeout(t); c?.destroy(); };
  }, [id, name]);
  return live ? <Room live={live} /> : <Message title="Opening the session…" />;
}

function Room({ live }: { live: LiveConnection }) {
  const st = useSyncExternalStore(live.subscribe, live.snapshot, live.snapshot);
  const [seen, setSeen] = useState(false);
  if (st.phase === "open" && !seen) setSeen(true);

  // Warn before closing the tab if the last few edits haven't been saved.
  useEffect(() => {
    if (st.saved || st.phase !== "open") return;
    const warn = (e: BeforeUnloadEvent) => { void live.save(); e.preventDefault(); };
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [st.saved, st.phase, live]);

  if (!seen) {
    if (st.phase === "missing") return <Message title="This session doesn't exist"><p>Check the link, or ask for it again.</p></Message>;
    if (st.phase === "ended") return <Message title="This session has ended"><p>Ask for a new link to carry on.</p></Message>;
    if (st.phase === "failed") return <Message title="The session didn't open"><p>Check your connection.</p><button type="button" onClick={() => location.reload()}>Try again</button></Message>;
    return <Message title="Opening the session…" />;
  }
  const over = st.phase !== "open";
  return (
    <PythonStudio title={st.title} code={live.text.toString()} share={{}} live={{
      connection: live, readOnly: over,
      note: over ? "Session ended. You can still download the code." : !st.online ? "Reconnecting… you can keep typing" : st.saved ? "Saved" : "Saving…",
      header: over ? null : <Controls live={live} host={st.host} people={st.people} />,
    }} />
  );
}

function Controls({ live, host, people }: { live: LiveConnection; host: boolean; people: { id: number; name: string; color: string; me: boolean }[] }) {
  const [label, setLabel] = useState("Copy link");
  const [problem, setProblem] = useState("");
  return (
    <>
      <ul className={s.people} aria-label="People here">
        {people.map((p) => <li key={p.id} style={{ background: p.color }}>{p.name}{p.me && " (you)"}</li>)}
      </ul>
      <button type="button" onClick={async () => {
        try { await navigator.clipboard.writeText(location.origin + location.pathname); setLabel("Copied"); }
        catch { setLabel("Copy it from the address bar"); }
        setTimeout(() => setLabel("Copy link"), 2500);
      }}>{label}</button>
      {host && <button type="button" onClick={async () => {
        if (!confirm("End the session for everyone? The link will stop working.")) return;
        try { setProblem(""); await live.end(); } catch { setProblem("Couldn't end it. Try again."); }
      }}>End session</button>}
      {problem && <span className={s.problem} role="alert">{problem}</span>}
    </>
  );
}
