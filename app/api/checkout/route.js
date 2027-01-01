import { NextResponse } from "next/server";
import { MercadoPagoConfig, Preference } from "mercadopago";
import { supabaseAdmin } from "@/lib/supabase";
import { siteUrl } from "@/lib/config";
import { buildOrder, OrderError } from "@/lib/order";

export async function POST(req) {
  try {
    const db = supabaseAdmin();
    const { customer, items, ship, settings, total } = await buildOrder(db, await req.json());
    if (!customer.email) throw new OrderError("Falta el correo");

    const { data: order, error: oe } = await db.from("orders")
      .insert({ customer, items, total, status: "pendiente", channel: "web" }).select("id").single();
    if (oe) throw oe;

    const mp = new Preference(new MercadoPagoConfig({ accessToken: process.env.MP_ACCESS_TOKEN }));
    const site = siteUrl();
    const pref = await mp.create({
      body: {
        items: [
          ...items.map((i) => ({ id: i.id, title: i.name, quantity: i.qty, unit_price: i.unit, currency_id: "CLP" })),
          ...(ship ? [{ id: "despacho", title: "Despacho", quantity: 1, unit_price: ship, currency_id: "CLP" }] : []),
        ],
        payer: { name: customer.name, email: customer.email },
        external_reference: order.id,
        notification_url: `${site}/api/mp-webhook`,
        back_urls: { success: `${site}/pago?estado=ok&pedido=${order.id}`, failure: `${site}/pago?estado=error`, pending: `${site}/pago?estado=pendiente&pedido=${order.id}` },
        auto_return: "approved",
        statement_descriptor: settings.name.slice(0, 22),
      },
    });
    return NextResponse.json({ url: pref.init_point, order: order.id });
  } catch (e) {
    if (e instanceof OrderError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error("checkout", e);
    return NextResponse.json({ error: "No pudimos iniciar el pago. Intenta de nuevo o pide por WhatsApp." }, { status: 500 });
  }
}
