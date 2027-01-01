import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { getStaff } from "@/lib/staff";

// Solo administradores: crea la cuenta de otro administrador.
export async function POST(req) {
  try {
    const db = supabaseAdmin();
    const me = await getStaff(req, db);
    if (!me) return NextResponse.json({ error: "Sin permiso" }, { status: 401 });
    const b = await req.json();
    const phone = String(b.phone || "").replace(/\D/g, "").slice(0, 15) || null;
    const name = String(b.name || "").trim().slice(0, 60), email = String(b.email || "").trim().toLowerCase(), password = String(b.password || "");
    if (!name || !/^\S+@\S+\.\S+$/.test(email)) return NextResponse.json({ error: "Falta el nombre o un correo válido" }, { status: 400 });
    if (password.length < 10) return NextResponse.json({ error: "La contraseña debe tener al menos 10 caracteres" }, { status: 400 });
    const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) return NextResponse.json({ error: error.code === "email_exists" ? "Ese correo ya tiene cuenta" : "No se pudo crear la cuenta" }, { status: 400 });
    const { error: se } = await db.from("staff").insert({ user_id: data.user.id, name, email, phone, invited_by: me.user_id });
    if (se) { await db.auth.admin.deleteUser(data.user.id); throw se; }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("usuarios", e);
    return NextResponse.json({ error: "No se pudo crear la cuenta" }, { status: 500 });
  }
}
