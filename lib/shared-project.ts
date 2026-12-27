import { cache } from "react";
import { supabase } from "./supabase-live";
import { cloudReady } from "./cloud-ready";

export interface SharedProject { id: string; title: string; code: string; files: Record<string, { url: string }> }

/** Reads a shared project on the server. Returns null when there's no such link. */
export const getSharedProject = cache(async (id: string): Promise<SharedProject | null> => {
  if (!cloudReady || !/^[0-9a-f]{12}$/.test(id)) return null;
  const { data, error } = await supabase().rpc("project_get", { p_id: id });
  if (error) throw new Error("Couldn't load the project: " + error.message);
  return data;
});
