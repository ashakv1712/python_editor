import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { applyAwarenessUpdate, Awareness, encodeAwarenessUpdate, removeAwarenessStates } from "y-protocols/awareness";
import * as Y from "yjs";

export interface Person { id: number; name: string; color: string; me: boolean }
export interface LiveState {
  phase: "opening" | "open" | "ended" | "missing" | "failed";
  title: string; host: boolean; online: boolean; saved: boolean; people: Person[];
}
const COLORS = ["#b3261e", "#1558b0", "#1b6e3c", "#7a3fb0", "#a34a00", "#00696e", "#a02669", "#5b5b00"];
const SEND_MS = 120, CURSOR_MS = 200, SAVE_MS = 800, SAVE_MAX_MS = 3000, BIG = 180_000, TIDY_AT = 100;

export function toText(b: Uint8Array) {
  let s = "";
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s);
}
const toBytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** A new document holding some code, ready to be saved as the start of a session. */
export function startingData(code: string) {
  const doc = new Y.Doc();
  doc.getText("code").insert(0, code.replace(/\r\n?/g, "\n"));
  return toText(Y.encodeStateAsUpdate(doc));
}

/**
 * Keeps one person's copy of the code in step with everyone else's.
 * Edits go two ways: straight to the others over the live channel, and into the database as autosave.
 * Yjs merges them, so it doesn't matter if an edit arrives twice or out of order.
 */
export class LiveConnection {
  readonly doc = new Y.Doc();
  readonly text = this.doc.getText("code");
  readonly awareness = new Awareness(this.doc);
  readonly undoManager = new Y.UndoManager(this.text);
  private state: LiveState = { phase: "opening", title: "", host: false, online: false, saved: true, people: [] };
  private listeners = new Set<() => void>();
  private channel: RealtimeChannel | null = null;
  private toSend: Uint8Array[] = [];
  private toSave: Uint8Array[] = [];
  private sendTimer?: ReturnType<typeof setTimeout>;
  private cursorTimer?: ReturnType<typeof setTimeout>;
  private saveTimer?: ReturnType<typeof setTimeout>;
  private firstUnsaved = 0;
  private saving = false;
  private saves = 0;
  private closed = false;

  constructor(private db: SupabaseClient, readonly id: string, name: string) {
    const color = COLORS[this.doc.clientID % COLORS.length];
    this.awareness.setLocalStateField("user", { name, color, colorLight: color + "33" });
    this.doc.on("update", this.onEdit);
    this.awareness.on("update", this.onCursor);
    addEventListener("pagehide", this.onLeavePage);
    addEventListener("pageshow", this.onReturn);
  }
  /** Takes this person's cursor away at once when they close the tab. */
  private onLeavePage = () => {
    this.flushEdits();
    removeAwarenessStates(this.awareness, [this.doc.clientID], "leaving");
    this.sendCursor();
  };
  private onReturn = (e: PageTransitionEvent) => { if (e.persisted) location.reload(); };

  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  snapshot = () => this.state;
  private set(p: Partial<LiveState>) { this.state = { ...this.state, ...p }; this.listeners.forEach((f) => f()); }

  // ---------------------------------------------------------------- opening and closing
  async open() {
    try {
      if (!(await this.check()) || this.closed) return;
      await this.pull();
      if (this.closed) return;
      this.undoManager.clear();
      this.people();
      this.set({ phase: "open" });
      await this.db.realtime.setAuth();
      if (!this.closed) this.join();
    } catch { if (!this.closed) this.set({ phase: "failed" }); }
  }

  /** Asks the database whether the session is still running. */
  private async check() {
    const { data, error } = await this.db.rpc("live_open", { p_id: this.id });
    if (error) throw error;
    if (this.closed) return false;
    if (data.state !== "open") { this.finish(data.state); return false; }
    this.set({ title: data.title, host: data.host });
    return true;
  }

  private join() {
    const on = (event: string, f: (p: Record<string, string>) => void) => this.channel!.on("broadcast", { event }, ({ payload }) => {
      try { f(payload ?? {}); } catch { /* ignore a message that can't be read */ }
    });
    this.channel = this.db.channel("live:" + this.id, { config: { private: true, broadcast: { self: false } } });
    on("edit", (p) => Y.applyUpdate(this.doc, toBytes(p.d), this));
    on("cursor", (p) => applyAwarenessUpdate(this.awareness, toBytes(p.d), this));
    // Someone arrived or came back: send what they're missing, and ask for what we're missing.
    on("hello", (p) => {
      this.sendMissing(p.v, true);
      this.sendCursor();
    });
    on("missing", (p) => { Y.applyUpdate(this.doc, toBytes(p.d), this); this.sendMissing(p.v, false); });
    on("pull", () => void this.pull().catch(() => {}));
    on("end", () => void this.check().catch(() => {}));
    this.channel.subscribe((status) => {
      if (this.closed) return;
      const online = status === "SUBSCRIBED";
      this.set({ online });
      if (!online) return;
      this.send("hello", { v: toText(Y.encodeStateVector(this.doc)) });
      this.sendCursor();
      this.pull().catch(() => {});
    });
  }

  private sendMissing(vector: string, askBack: boolean) {
    const d = Y.encodeStateAsUpdate(this.doc, toBytes(vector));
    const mine = askBack ? { v: toText(Y.encodeStateVector(this.doc)) } : null;
    if (d.length > BIG) { if (!this.toSave.length) this.send("pull", {}); return; }
    if (mine) this.send("missing", { d: toText(d), ...mine });
    else if (d.length > 2) this.send("edit", { d: toText(d) });
  }

  private send(event: string, payload: object) {
    if (this.channel && this.state.online) void this.channel.send({ type: "broadcast", event, payload });
  }

  async end() {
    await this.save();
    const { data, error } = await this.db.rpc("live_end", { p_id: this.id });
    if (error || !data) throw error ?? new Error("not the host");
    this.send("end", {});
    // Let the message leave before closing the channel.
    setTimeout(() => this.finish("ended"), 300);
  }

  private finish(phase: "ended" | "missing") {
    this.set({ phase, online: false });
    this.leave();
  }

  private leave() {
    clearTimeout(this.sendTimer); clearTimeout(this.cursorTimer);
    if (this.channel) void this.db.removeChannel(this.channel);
    this.channel = null;
    removeAwarenessStates(this.awareness, [...this.awareness.getStates().keys()].filter((k) => k !== this.doc.clientID), this);
  }

  destroy() {
    if (this.closed) return;
    this.flushEdits();
    removeAwarenessStates(this.awareness, [this.doc.clientID], "leaving");
    this.sendCursor();
    void this.save();
    this.closed = true;
    removeEventListener("pagehide", this.onLeavePage);
    removeEventListener("pageshow", this.onReturn);
    this.doc.off("update", this.onEdit);
    this.awareness.off("update", this.onCursor);
    this.leave();
    this.awareness.destroy();
  }

  // ---------------------------------------------------------------- live edits and cursors
  private onEdit = (update: Uint8Array, origin: unknown) => {
    if (origin === this || this.state.phase !== "open") return;
    this.toSend.push(update);
    this.sendTimer ??= setTimeout(() => this.flushEdits(), SEND_MS);
    this.toSave.push(update);
    this.set({ saved: false });
    this.planSave();
  };

  private flushEdits() {
    clearTimeout(this.sendTimer); this.sendTimer = undefined;
    if (!this.toSend.length) return;
    const d = Y.mergeUpdates(this.toSend);
    this.toSend = [];
    // Very large pastes are too big for the live channel. The others fetch them once saved.
    if (d.length > BIG) void this.save().then(() => this.send("pull", {}));
    else this.send("edit", { d: toText(d) });
  }

  private onCursor = (_: unknown, origin: unknown) => {
    this.people();
    if (origin !== this) this.cursorTimer ??= setTimeout(() => this.sendCursor(), CURSOR_MS);
  };
  private sendCursor() {
    clearTimeout(this.cursorTimer); this.cursorTimer = undefined;
    this.send("cursor", { d: toText(encodeAwarenessUpdate(this.awareness, [this.doc.clientID])) });
  }
  private people() {
    const people = [...this.awareness.getStates()].filter(([, s]) => s.user)
      .map(([id, s]) => ({ id, name: String(s.user.name).slice(0, 30), color: String(s.user.color), me: id === this.doc.clientID }))
      .sort((a, b) => Number(b.me) - Number(a.me) || a.id - b.id);
    if (JSON.stringify(people) !== JSON.stringify(this.state.people)) this.set({ people });
  }

  // ---------------------------------------------------------------- autosave
  private planSave(wait = SAVE_MS) {
    this.firstUnsaved ||= Date.now();
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.save(), Math.max(0, Math.min(wait, this.firstUnsaved + SAVE_MAX_MS - Date.now())));
  }

  async save(): Promise<void> {
    clearTimeout(this.saveTimer);
    if (this.saving || !this.toSave.length) return;
    this.saving = true;
    const batch = this.toSave;
    this.toSave = []; this.firstUnsaved = 0;
    let failed = false;
    try {
      const { error } = await this.db.from("live_updates").insert({ session_id: this.id, data: toText(Y.mergeUpdates(batch)) });
      if (error) throw error;
    } catch {
      failed = true;
      this.toSave = [...batch, ...this.toSave];
    }
    this.saving = false;
    if (this.closed) return;
    if (failed) {
      // Refused because the session ended, or just a bad connection? Find out, then keep trying.
      const running = await this.check().catch(() => true);
      if (running && !this.closed) { this.firstUnsaved = Date.now() + SAVE_MAX_MS; this.planSave(3000); }
      return;
    }
    if (this.toSave.length) this.planSave();
    else this.set({ saved: true });
    if (++this.saves % TIDY_AT === 0) this.pull().catch(() => {});
  }

  /** Loads every saved edit, and combines them when there are a lot. */
  private async pull() {
    const ids: number[] = [];
    for (let last = 0; ;) {
      const { data, error } = await this.db.from("live_updates").select("id,data").eq("session_id", this.id).gt("id", last).order("id").limit(500);
      if (error) throw error;
      if (this.closed) return;
      Y.transact(this.doc, () => { for (const r of data) Y.applyUpdate(this.doc, toBytes(r.data), this); }, this);
      ids.push(...data.map((r) => r.id));
      if (data.length < 500) break;
      last = ids[ids.length - 1];
    }
    if (ids.length > TIDY_AT) await this.db.rpc("live_compact", { p_id: this.id, p_ids: ids, p_data: toText(Y.encodeStateAsUpdate(this.doc)) });
  }
}
