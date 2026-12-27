"use client";
import type { View } from "./usePlayer";
import s from "./studio.module.css";

/** Switches the preview between the drawing and the text output. */
export function ViewTabs({ view, show, unread }: { view: View; show: (v: View) => void; unread: boolean }) {
  return (
    <div className={s.viewTabs} role="group" aria-label="Screen">
      <button type="button" aria-pressed={view === "canvas"} onClick={() => show("canvas")}>Canvas</button>
      <button type="button" aria-pressed={view === "output"} onClick={() => show("output")}>
        Output{unread && <span className={s.dot} role="img" aria-label="new output" />}
      </button>
    </div>
  );
}
