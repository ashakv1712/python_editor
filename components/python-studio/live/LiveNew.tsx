"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase-live";
import { startingData } from "./LiveConnection";
import { Message, SignIn } from "./SignIn";
import { type Start, takeStart } from "./start";

const BLANK: Start = { title: "New project", code: 'def setup():\n  createCanvas(400, 400)\n\ndef draw():\n  background("skyblue")\n' };

export function LiveNew() {
  return <SignIn why="Sign in to start a live session">{() => <Create />}</SignIn>;
}

function Create() {
  const router = useRouter();
  const [failed, setFailed] = useState("");
  const start = useRef<Start | null>(null);
  const busy = useRef(false);

  async function create() {
    if (busy.current) return;
    busy.current = true;
    start.current ??= takeStart() ?? BLANK;
    const { data, error } = await supabase().rpc("live_create", { p_title: start.current.title, p_data: startingData(start.current.code) });
    if (error) { busy.current = false; setFailed(error.message.startsWith("Only teachers") ? "Only teachers can start a live session. Ask your teacher for a link." : "Check your connection and try again. Your code is still here."); } else router.replace("/live/" + data);
  }
  useEffect(() => { if (!failed) void create(); });

  if (!failed) return <Message title="Starting your session…" />;
  return (
    <Message title="The session didn't start">
      <p>{failed}</p>
      <button type="button" onClick={() => setFailed("")}>Try again</button>
    </Message>
  );
}
