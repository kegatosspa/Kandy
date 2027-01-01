import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { isUuid } from "@/lib/order";
import { getStaff } from "@/lib/staff";
import { mailReady, sendTicket, sendDelivery, notifyStaff } from "@/lib/mail";

// Solo administradores. Al cliente: "ticket" y "entrega_cliente". Al equipo: "compra", "despacho" y "entrega" (esta avisa también al cliente).
export async function POST(req) {
  try {
    const db = supabaseAdmin();
    if (!(await getStaff(req, db))) return NextResponse.json({ error: "Sin permiso" }, { status: 401 });
    if (!mailReady()) return NextResponse.json({ error: "El correo automático no está configurado" }, { status: 503 });
    const { order, kind } = await req.json();
    const { data: o } = isUuid(order) ? await db.from("orders").select("*").eq("id", order).maybeSingle() : {};
    if (!o) return NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 });
    const done = { compra: true, despacho: o.shipped_at, entrega: o.delivered_at };
    if (kind in done) {
      if (!done[kind]) return NextResponse.json({ error: "Ese paso aún no está registrado" }, { status: 400 });
      const r = await Promise.allSettled([notifyStaff(db, o.id, kind), kind === "entrega" && !o.delivery_notice_at ? sendDelivery(db, o) : null]);
      r.filter((x) => x.status === "rejected").forEach((x) => console.error("aviso", x.reason));
      return NextResponse.json({ ok: true, client: r[1].status === "fulfilled" && !!r[1].value });
    }
    if (!["ticket", "entrega_cliente"].includes(kind)) return NextResponse.json({ error: "Aviso desconocido" }, { status: 400 });
    if (!o.customer?.email) return NextResponse.json({ error: "El cliente no tiene correo" }, { status: 400 });
    if (kind === "entrega_cliente" && !o.delivered_at) return NextResponse.json({ error: "El pedido no está entregado" }, { status: 400 });
    await (kind === "entrega_cliente" ? sendDelivery : sendTicket)(db, o);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("aviso", e);
    return NextResponse.json({ error: "No se pudo enviar el correo" }, { status: 500 });
  }
}
