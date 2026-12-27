"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase-live";
import { SignIn } from "../live/SignIn";
import s from "../studio.module.css";

interface Row { id: string; title: string; updated_at: string }

export function MyProjects() {
  return <SignIn why="Sign in to see your projects" note="These are the projects you've made links for.">{(user) => <List key={user.id} />}</SignIn>;
}

function List() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [problem, setProblem] = useState("");
  useEffect(() => {
    let gone = false;
    void supabase().rpc("project_mine").then(({ data, error }) => {
      if (gone) return;
      if (error) setProblem("Your projects didn't load. Refresh to try again."); else setRows(data);
    });
    return () => { gone = true; };
  }, []);
  return (
    <main className={s.list}>
      <h1>My projects</h1>
      <Link href="/">New project</Link>
      {problem && <p className={s.problem} role="alert">{problem}</p>}
      {rows?.length === 0 && <p>Nothing here yet. Press Share in the editor to add a project.</p>}
      <ul>{rows?.map((r) => (
        <li key={r.id}>
          <strong>{r.title}</strong>
          <a href={"/view/" + r.id}>App</a><a href={"/ide/" + r.id}>Code</a>
          <button type="button" aria-label={`Delete ${r.title}`} onClick={async () => {
            if (!confirm(`Delete "${r.title}"? Its links will stop working.`)) return;
            const { data } = await supabase().rpc("project_delete", { p_id: r.id });
            if (data) setRows((x) => x!.filter((y) => y.id !== r.id)); else setProblem("It wasn't deleted. Try again.");
          }}>Delete</button>
        </li>
      ))}</ul>
    </main>
  );
}
