import { NextResponse, after } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { isUuid } from "@/lib/order";
import { getStaff } from "@/lib/staff";
import { boletaMode, emitBoleta } from "@/lib/boleta";
import { sendTicket } from "@/lib/mail";

export const maxDuration = 60;

// Solo administradores. Sin "order" informa el modo; con "order" emite la boleta de esa venta.
// "auto" es la emisión al confirmar un pago: nunca actúa en modo de prueba.
export async function POST(req) {
  try {
    const db = supabaseAdmin();
    if (!(await getStaff(req, db))) return NextResponse.json({ error: "Sin permiso" }, { status: 401 });
    const { order, auto, force } = await req.json();
    const mode = boletaMode();
    if (!order) return NextResponse.json({ mode });
    if (!isUuid(order)) return NextResponse.json({ error: "Venta inválida" }, { status: 400 });
    if (auto && mode !== "real") return NextResponse.json({ ok: false, mode });
    const r = await emitBoleta(db, order, { force: force === true });
    if (r.ok && !r.test) after(async () => {
      const { data: o } = await db.from("orders").select("*").eq("id", order).single();
      await sendTicket(db, o).catch((e) => console.error("correo", e));
    });
    return NextResponse.json(r, { status: r.ok ? 200 : 409 });
  } catch (e) {
    console.error("boleta", e);
    return NextResponse.json({ error: "No se pudo emitir la boleta" }, { status: 500 });
  }
}
