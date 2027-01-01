import { supabase } from "./supabase";
import { DEFAULT_SETTINGS } from "./config";

export async function getStore() {
  if (!supabase) return { settings: DEFAULT_SETTINGS, products: [] };
  const [s, p] = await Promise.all([
    supabase.from("settings").select("data").eq("id", 1).maybeSingle(),
    supabase.from("products").select("*").eq("active", true).order("sort").order("created_at"),
  ]);
  return { settings: { ...DEFAULT_SETTINGS, ...(s.data?.data || {}) }, products: p.data || [] };
}
