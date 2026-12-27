"use client";
import type { User } from "@supabase/supabase-js";
import { type ReactNode, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase-live";
import s from "../studio.module.css";

/** Only the first name is shown to other people. */
export const firstName = (u: User) =>
  String(u.user_metadata.given_name || u.user_metadata.full_name || u.user_metadata.name || "Guest").trim().split(/\s+/)[0].slice(0, 30);

export function Message({ title, children }: { title: string; children?: ReactNode }) {
  return <main className={s.message}><h1>{title}</h1>{children}</main>;
}

/** Asks for a Google sign-in, then shows its children. */
export function SignIn({ why, note = "Your first name will show next to your cursor.", children }: { why: string; note?: string; children: (user: User) => ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    let off = () => {};
    // Waiting a tick keeps this out of the first render.
    const t = setTimeout(() => {
      try {
        const { data } = supabase().auth.onAuthStateChange((_, session) =>
          setUser((now) => (now && now.id === session?.user.id ? now : session?.user ?? null)));
        off = () => data.subscription.unsubscribe();
        if (new URLSearchParams(location.search).has("error")) setProblem("Google sign-in didn't finish. Please try again.");
      } catch (e) { setProblem((e as Error).message); setUser(null); }
    });
    return () => { clearTimeout(t); off(); };
  }, []);

  if (user === undefined) return <Message title="One moment…" />;
  if (user) return children(user);
  return (
    <Message title={why}>
      <p>{note}</p>
      <button type="button" onClick={async () => {
        setProblem("");
        try {
          const { error } = await supabase().auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname } });
          if (error) throw error;
        } catch (e) { setProblem((e as Error).message); }
      }}>Continue with Google</button>
      {problem && <p className={s.problem} role="alert">{problem}</p>}
    </Message>
  );
}
