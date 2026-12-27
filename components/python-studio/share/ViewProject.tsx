"use client";
import { useEffect } from "react";
import { type Files, usePlayer } from "../usePlayer";
import s from "../studio.module.css";

/** Just the running project, filling the window. Also works inside an iframe on another site. */
export function ViewProject({ title, code, files }: { title: string; code: string; files: Files }) {
  const { frame, run } = usePlayer();
  useEffect(() => { run(code, files); }, [run, code, files]);
  return <main className={s.view}><iframe {...frame} title={title} /></main>;
}
