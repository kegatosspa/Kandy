import { supabase } from "./supabase";
// Llama a una ruta del servidor con la sesión del administrador. status 0 = sin conexión.
export async function staffPost(path, body) {
  const { data } = await supabase.auth.getSession();
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token}` }, body: JSON.stringify(body) }).catch(() => null);
  const j = await r?.json().catch(() => null);
  return { ok: !!r?.ok, status: r?.status || 0, data: j, error: j?.error };
}
export const waPhone = (t) => { const d = String(t || "").replace(/\D/g, ""); return d.length === 9 ? "56" + d : d.length >= 10 ? d : ""; };
