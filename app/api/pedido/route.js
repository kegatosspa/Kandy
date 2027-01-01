import { NextResponse, after } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { notifyStaff } from "@/lib/mail";
import { buildOrder, isUuid, OrderError } from "@/lib/order";

// Guarda como "pendiente" un pedido que el cliente envía por WhatsApp.
export async function POST(req) {
  try {
    const body = await req.json();
    if (!isUuid(body.id)) throw new OrderError("Pedido inválido");
    const db = supabaseAdmin();
    const { customer, items, total } = await buildOrder(db, body);
    if (!customer.phone && !customer.email) throw new OrderError("Falta teléfono o correo");
    // Mismo id = mismo pedido: si el cliente pulsa dos veces, no se duplica
    const { error } = await db.from("orders").insert({ id: body.id, customer, items, total, status: "pendiente", channel: "whatsapp" });
    if (error && error.code !== "23505") throw error;
    // Aviso a los administradores. Con más de 20 pedidos en una hora no se envía, para que nadie pueda llenarles el correo.
    if (!error) after(async () => {
      const { count } = await db.from("orders").select("id", { count: "exact", head: true }).eq("channel", "whatsapp").gte("created_at", new Date(Date.now() - 36e5).toISOString());
      if (count <= 20) await notifyStaff(db, body.id, "compra").catch((e) => console.error("correo", e));
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof OrderError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error("pedido", e);
    return NextResponse.json({ error: "No se pudo guardar el pedido" }, { status: 500 });
  }
}
