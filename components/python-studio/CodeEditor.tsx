"use client";
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { basicSetup } from "codemirror";
import { Compartment, EditorState, Prec, StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, hoverTooltip, keymap } from "@codemirror/view";
import { indentWithTab } from "@codemirror/commands";
import { indentUnit } from "@codemirror/language";
import { python } from "@codemirror/lang-python";
import type { CompletionContext } from "@codemirror/autocomplete";
import { yCollab, yUndoManagerKeymap } from "y-codemirror.next";
import { DOCS } from "./docs";
import type { LiveConnection } from "./live/LiveConnection";

export interface EditorHandle { insert: (text: string) => void }
interface Props { value: string; onChange: (v: string) => void; onRun: () => void; errorLine: number | null; live?: LiveConnection; readOnly?: boolean; className?: string }

const isTurtle = (code: string) => /^\s*(import|from)\s+.*\bturtle\b/m.test(code);

function complete(ctx: CompletionContext) {
  const word = ctx.matchBefore(/[\w.]+/);
  if (!word || (word.from === word.to && !ctx.explicit)) return null;
  const dot = word.text.lastIndexOf(".");
  const turtle = isTurtle(ctx.state.doc.toString());
  const seen = new Set<string>();
  const options = DOCS.flatMap((d) => {
    const isMethod = d.use.split("(")[0].includes(".");
    if (d.lib !== "python" && (d.lib === "turtle") !== turtle) return [];
    if ((dot >= 0) !== isMethod) return [];
    const label = d.name.split(".").pop()!;
    if (d.lib === "python" && isMethod && word.text.slice(0, dot) !== d.name.split(".")[0]) return [];
    if (seen.has(label) || !/^\w+$/.test(label)) return [];
    seen.add(label);
    return [{ label, type: d.use.includes("(") ? "function" : "variable", detail: d.use.slice(d.use.indexOf("(") >= 0 ? d.use.indexOf("(") : d.use.length), info: d.about }];
  });
  return { from: word.from + dot + 1, options, validFor: /^\w*$/ };
}

const hover = hoverTooltip((view, pos) => {
  const line = view.state.doc.lineAt(pos), at = pos - line.from;
  for (const m of line.text.matchAll(/[A-Za-z_]\w*/g)) {
    if (at < m.index || at > m.index + m[0].length) continue;
    const turtle = isTurtle(view.state.doc.toString());
    const d = DOCS.find((d) => d.name.split(".").pop() === m[0] && (d.lib === "python" || (d.lib === "turtle") === turtle));
    if (!d) return null;
    return {
      pos: line.from + m.index, end: line.from + m.index + m[0].length, above: true,
      create() {
        const dom = document.createElement("div"), code = document.createElement("code"), p = document.createElement("div");
        dom.style.cssText = "padding:8px 10px;max-width:340px;font:13px/1.45 system-ui,sans-serif";
        code.textContent = d.use; code.style.fontWeight = "600"; p.textContent = d.about; dom.append(code, p);
        return { dom };
      },
    };
  }
  return null;
});

const setError = StateEffect.define<number | null>();
const errorMark = StateField.define({
  create: () => Decoration.none,
  update(marks, tr) {
    if (tr.docChanged) marks = Decoration.none;
    for (const e of tr.effects) if (e.is(setError))
      marks = e.value && e.value <= tr.state.doc.lines
        ? Decoration.set([Decoration.line({ attributes: { style: "background:#ffd9d4" } }).range(tr.state.doc.line(e.value).from)]) : Decoration.none;
    return marks;
  },
  provide: (f) => EditorView.decorations.from(f),
});

const locked = new Compartment();
/** Shared typing, with each person's name always showing above their cursor. */
const shared = (live: LiveConnection) => [
  Prec.high(keymap.of(yUndoManagerKeymap)),
  yCollab(live.text, live.awareness, { undoManager: live.undoManager }),
  EditorView.theme({
    ".cm-content": { paddingTop: "22px" }, ".cm-gutters": { paddingTop: "0" },
    ".cm-ySelectionInfo": { opacity: "1", fontFamily: "system-ui, sans-serif", fontSize: "12px", lineHeight: "1.3", padding: "1px 5px", borderRadius: "4px 4px 4px 0", top: "-1.45em", fontWeight: "600" },
    ".cm-ySelectionCaretDot": { display: "none" },
  }),
];

export const CodeEditor = forwardRef<EditorHandle, Props>(function CodeEditor({ value, onChange, onRun, errorLine, live, readOnly = false, className }, ref) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const cb = useRef({ onChange, onRun });
  useEffect(() => { cb.current = { onChange, onRun }; });

  useEffect(() => {
    const v = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: live ? live.text.toString() : value,
        extensions: [
          Prec.highest(keymap.of([{ key: "Mod-Enter", run: () => { cb.current.onRun(); return true; } }])),
          basicSetup, python(), indentUnit.of("  "), keymap.of([indentWithTab]), errorMark, hover, locked.of(EditorState.readOnly.of(readOnly)), live ? shared(live) : [],
          EditorState.languageData.of(() => [{ autocomplete: complete }]),
          EditorView.contentAttributes.of({ "aria-label": "Python code" }),
          EditorView.updateListener.of((u) => { if (u.docChanged) cb.current.onChange(u.state.doc.toString()); }),
          EditorView.theme({
            "&": { height: "100%", fontSize: "15px", backgroundColor: "transparent" }, "&.cm-focused": { outline: "none" },
            ".cm-scroller": { fontFamily: "ui-monospace, Consolas, monospace", lineHeight: "1.55" },
            ".cm-gutters": { backgroundColor: "transparent", border: "0", color: "#76828d" },
          }),
        ],
      }),
    });
    view.current = v;
    return () => { v.destroy(); view.current = null; };
    // The editor owns its text after this; outside changes are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const v = view.current;
    if (v && !live && v.state.doc.toString() !== value) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } });
  }, [value, live]);
  useEffect(() => { view.current?.dispatch({ effects: locked.reconfigure(EditorState.readOnly.of(readOnly)) }); }, [readOnly]);
  useEffect(() => { view.current?.dispatch({ effects: setError.of(errorLine) }); }, [errorLine]);

  useImperativeHandle(ref, () => ({
    /** Adds code on the current line if it's empty, otherwise on a new line below, matching the indent. */
    insert(text) {
      const v = view.current;
      if (!v || v.state.readOnly) return;
      const { doc, selection } = v.state;
      const line = doc.lineAt(selection.main.head);
      let from: number, insert: string;
      if (/^(def|import) /.test(text)) {
        if (text.startsWith("import ")) { from = 0; insert = text + "\n"; }
        else { from = doc.length; insert = (doc.length ? "\n\n" : "") + text + "\n"; }
      } else {
        const empty = !line.text.trim();
        // On an empty line, line up with the code above it.
        let above = line;
        while (!above.text.trim() && above.number > 1) above = doc.line(above.number - 1);
        const pad = above.text.match(/^\s*/)![0] + (/:\s*(#.*)?$/.test(above.text) ? "  " : "");
        from = line.to;
        insert = (empty ? pad.slice(line.length) : "\n" + pad) + text.split("\n").join("\n" + pad);
      }
      v.dispatch({ changes: { from, insert }, selection: { anchor: from + insert.length }, scrollIntoView: true });
      v.focus();
    },
  }), []);

  return <div ref={host} className={className} />;
});
