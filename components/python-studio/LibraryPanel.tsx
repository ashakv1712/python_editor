"use client";
import { useMemo, useState } from "react";
import { type Doc, type Lib, searchDocs } from "./docs";
import s from "./studio.module.css";

const TABS: [Lib | "all", string][] = [["p5", "p5"], ["turtle", "Turtle"], ["python", "Python"], ["all", "All"]];

export function LibraryPanel({ start, onTry, onInsert }: { start: Lib; onTry: (d: Doc) => void; onInsert: (d: Doc) => void }) {
  const [lib, setLib] = useState<Lib | "all">(start);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const found = useMemo(() => searchDocs(q, lib), [q, lib]);
  const elsewhere = useMemo(() => (q && lib !== "all" && !found.length ? searchDocs(q, "all").length : 0), [q, lib, found]);
  const id = (d: Doc) => d.lib + d.use;

  return (
    <>
      <input className={s.search} type="search" value={q} onChange={(e) => setQ(e.target.value)}
        placeholder="Search, e.g. circle or random" aria-label="Search commands" />
      <div className={s.tabs} role="group" aria-label="Which library">
        {TABS.map(([k, label]) => <button key={k} type="button" aria-pressed={lib === k} onClick={() => setLib(k)}>{label}</button>)}
      </div>
      <div className={s.scroll}>
        {!found.length && (
          <p className={s.hint}>
            {elsewhere ? <>Nothing here. <button type="button" className={s.link} onClick={() => setLib("all")}>Show {elsewhere} in the other libraries</button></>
              : `No command matches "${q}". Try a simpler word.`}
          </p>
        )}
        {found.map((d, i) => {
          const isOpen = open === id(d), prev = found[i - 1];
          return (
            <div key={id(d)}>
              {!q && (prev?.group !== d.group || prev?.lib !== d.lib) && <h3 className={s.group}>{d.group}</h3>}
              <div className={s.doc} data-open={isOpen}>
                <button type="button" className={s.docHead} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : id(d))}>
                  <code>{d.use}</code><span>{d.about}</span>
                </button>
                {isOpen && (
                  <div className={s.docBody}>
                    <pre>{d.example}</pre>
                    <div className={s.row}>
                      <button type="button" onClick={() => onTry(d)}>Try it</button>
                      <button type="button" onClick={() => onInsert(d)}>Insert</button>
                      <button type="button" onClick={async () => {
                        try { await navigator.clipboard.writeText(d.example); setCopied(id(d)); } catch { setCopied(null); }
                      }}>{copied === id(d) ? "Copied" : "Copy"}</button>
                      <a href={d.link} target="_blank" rel="noreferrer">Full docs ↗</a>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
