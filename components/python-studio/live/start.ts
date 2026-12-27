const KEY = "live-start";
export interface Start { title: string; code: string }

/** Remembers the project, then goes to the page that signs in and starts the session. */
export function startLive(p: Start) {
  sessionStorage.setItem(KEY, JSON.stringify(p));
  location.assign(location.origin + "/live/new");
}
export function takeStart(): Start | null {
  try {
    const v = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return v ? JSON.parse(v) : null;
  } catch { return null; }
}
