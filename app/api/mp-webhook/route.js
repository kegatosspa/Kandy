import { NextResponse, after } from "next/server";
import { MercadoPagoConfig, Payment } from "mercadopago";
import { supabaseAdmin } from "@/lib/supabase";
import { sendTicket, notifyStaff } from "@/lib/mail";
import { boletaMode, emitBoleta } from "@/lib/boleta";

export const maxDuration = 60;

const CARD = ["credit_card", "debit_card", "prepaid_card"];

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
    const change = {};
    if (pay.status === "approved" && !order.paid_at) {
      // Si ya se había enviado o entregado, conserva ese estado y solo anota el pago
      if (["enviado", "entregado"].includes(order.status)) change.paid_at = new Date().toISOString();
      else status = "pagado";
    }
    // Un intento fallido no debe anular una venta que ya se pagó con otro intento
    else if (["rejected", "cancelled"].includes(pay.status) && order.status === "pendiente") status = "rechazado";
    else if (["refunded", "charged_back"].includes(pay.status) && order.mp_payment_id === String(pay.id)) status = "rechazado";

    if (status !== order.status || change.paid_at) {
      // Al pasar a pagado, la base de datos registra la venta y descuenta el stock (ver supabase/ventas.sql).
      // Se compara el estado anterior para procesar cada cambio una sola vez.
      const { data: upd, error } = await db.from("orders")
        .update({ ...change, status, mp_payment_id: String(pay.id), payment_method: CARD.includes(pay.payment_type_id) ? "tarjeta" : "mercadopago" })
        .eq("id", orderId).eq("status", order.status).select("id");
      if (error) throw error; // Mercado Pago reintenta el aviso
      // Si el correo falla, la venta igual queda registrada y se puede reenviar desde el panel
      if (upd?.length && status !== "rechazado") after(async () => {
        // Con tarjeta el comprobante vale como boleta; en otros medios se emite la boleta antes de enviar el ticket
        if (boletaMode() === "real") await emitBoleta(db, orderId).catch((e) => console.error("boleta", e));
        const r = await Promise.allSettled([sendTicket(db, order), notifyStaff(db, orderId, "compra")]);
        r.filter((x) => x.status === "rejected").forEach((x) => console.error("correo", x.reason));
      });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("webhook", e);
    return NextResponse.json({ error: "error" }, { status: 500 });
  }
}
