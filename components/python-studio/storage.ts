import type { Files } from "./usePlayer";
export interface Draft { code: string; files: Files }

/** Keeps a draft in this browser only. Fails quietly when storage is blocked. */
function store<T>(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  return new Promise((done) => {
    try {
      const open = indexedDB.open("python-studio", 1);
      open.onupgradeneeded = () => open.result.createObjectStore("drafts");
      open.onerror = () => done(null);
      open.onsuccess = () => {
        const r = act(open.result.transaction("drafts", mode).objectStore("drafts"));
        r.onsuccess = () => { done(r.result ?? null); open.result.close(); };
        r.onerror = () => { done(null); open.result.close(); };
      };
    } catch { done(null); }
  });
}
export const loadDraft = (key: string) => store<Draft>("readonly", (s) => s.get(key));
export const saveDraft = (key: string, d: Draft) => store("readwrite", (s) => s.put(d, key));
export const clearDraft = (key: string) => store("readwrite", (s) => s.delete(key));
