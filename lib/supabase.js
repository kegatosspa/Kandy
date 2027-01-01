import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// Cliente público (navegador y lectura en servidor)
export const supabase = url && anon ? createClient(url, anon) : null;

// Cliente con permisos totales: SOLO en el servidor (rutas /api)
export function supabaseAdmin() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Faltan variables de Supabase");
  return createClient(url, key, { auth: { persistSession: false } });
}
