import { NextResponse } from "next/server";
import { MercadoPagoConfig, Payment } from "mercadopago";
import { supabaseAdmin } from "@/lib/supabase";

// Mercado Pago avisa aquí cada cambio de un pago. Consultamos el pago
// directamente a Mercado Pago, así un aviso falso no puede marcar nada como pagado.
export async function POST(req) {
  try {
    const url = new URL(req.url);
    let body = {};
    try { body = await req.json(); } catch {}
    const type = body.type || url.searchParams.get("type") || url.searchParams.get("topic");
    const id = body.data?.id || url.searchParams.get("data.id") || url.searchParams.get("id");
    if (type !== "payment" || !id) return NextResponse.json({ ok: true });

    const pay = await new Payment(new MercadoPagoConfig({ accessToken: process.env.MP_ACCESS_TOKEN })).get({ id });
    const orderId = pay.external_reference;
    if (!orderId) return NextResponse.json({ ok: true });

    const db = supabaseAdmin();
    const { data: order } = await db.from("orders").select("*").eq("id", orderId).maybeSingle();
    if (!order) return NextResponse.json({ ok: true });

    let status = order.status;
    if (pay.status === "approved") status = "pagado";
    else if (["rejected", "cancelled", "refunded", "charged_back"].includes(pay.status)) status = "rechazado";

    if (status !== order.status && ["pendiente", "rechazado", "pagado"].includes(order.status)) {
      // Solo pasa a pagado una vez: compara el estado anterior para no descontar stock dos veces
      const { data: upd } = await db.from("orders")
        .update({ status, mp_payment_id: String(pay.id) })
        .eq("id", orderId).eq("status", order.status).select("id");
      if (upd?.length && status === "pagado") await db.rpc("descontar_stock", { p_items: order.items });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("webhook", e);
    return NextResponse.json({ error: "error" }, { status: 500 });
  }
}
