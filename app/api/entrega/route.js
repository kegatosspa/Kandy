import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { isUuid } from "@/lib/order";
import { linkLimit } from "@/lib/config";
import { notifyStaff, sendDelivery } from "@/lib/mail";

// El repartidor confirma la entrega con su enlace, sin entrar al panel. Sirve una sola vez.
export async function POST(req) {
  try {
    const { token, received_by } = await req.json();
    const db = supabaseAdmin();
    const open = (q) => q.eq("delivery_token", token).is("delivered_at", null).gte("shipped_at", linkLimit());
    const { data: o } = isUuid(token) ? await open(db.from("orders").select("id,courier")).maybeSingle() : {};
    if (!o) return NextResponse.json({ error: "Este enlace ya no sirve" }, { status: 410 });
    const { data: upd, error } = await open(db.from("orders").update({
      status: "entregado", received_by: String(received_by || "").trim().slice(0, 80) || null,
      delivered_by: o.courier ? `Repartidor ${o.courier}` : "Repartidor",
    })).select("*");
    if (error) throw error;
    if (!upd.length) return NextResponse.json({ error: "Este enlace ya no sirve" }, { status: 410 });
    const r = await Promise.allSettled([notifyStaff(db, o.id, "entrega"), sendDelivery(db, upd[0])]);
    r.filter((x) => x.status === "rejected").forEach((x) => console.error("correo", x.reason));
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("entrega", e);
    return NextResponse.json({ error: "No se pudo guardar. Intenta de nuevo." }, { status: 500 });
  }
}
