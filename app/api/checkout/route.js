import { NextResponse } from "next/server";
import { MercadoPagoConfig, Preference } from "mercadopago";
import { supabaseAdmin } from "@/lib/supabase";
import { DEFAULT_SETTINGS, finalPrice, siteUrl } from "@/lib/config";

const clean = (v, n = 200) => String(v ?? "").trim().slice(0, n);

export async function POST(req) {
  try {
    const body = await req.json();
    const wanted = (Array.isArray(body.items) ? body.items : [])
      .map((i) => ({ id: clean(i.id, 40), qty: Math.floor(+i.qty) }))
      .filter((i) => i.id && i.qty > 0 && i.qty <= 99);
    const c = body.customer || {};
    const customer = {
      name: clean(c.name, 80), phone: clean(c.phone, 20), email: clean(c.email, 120),
      delivery: clean(c.delivery, 40), address: clean(c.address, 200), note: clean(c.note, 300),
    };
    if (!wanted.length) return NextResponse.json({ error: "El carrito está vacío" }, { status: 400 });
    if (!customer.name || !customer.email) return NextResponse.json({ error: "Faltan nombre o correo" }, { status: 400 });

    const db = supabaseAdmin();
    // Los precios se toman de la base de datos, nunca del navegador
    const { data: prods, error } = await db.from("products").select("*").in("id", wanted.map((i) => i.id)).eq("active", true);
    if (error) throw error;
    const items = [];
    for (const w of wanted) {
      const p = prods.find((x) => x.id === w.id);
      if (!p) return NextResponse.json({ error: "Un producto ya no está disponible" }, { status: 409 });
      if (p.stock < w.qty) return NextResponse.json({ error: `Solo quedan ${p.stock} de ${p.name}` }, { status: 409 });
      items.push({ id: p.id, name: p.name, qty: w.qty, unit: finalPrice(p) });
    }
    const { data: st } = await db.from("settings").select("data").eq("id", 1).maybeSingle();
    const settings = { ...DEFAULT_SETTINGS, ...(st?.data || {}) };
    const ship = customer.delivery.startsWith("Despacho") ? Math.max(0, +settings.shippingCost || 0) : 0;
    const total = items.reduce((s, i) => s + i.unit * i.qty, 0) + ship;

    const { data: order, error: oe } = await db.from("orders")
      .insert({ customer, items, total: total, status: "pendiente" }).select("id").single();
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
        back_urls: { success: `${site}/pago?estado=ok`, failure: `${site}/pago?estado=error`, pending: `${site}/pago?estado=pendiente` },
        auto_return: "approved",
        statement_descriptor: settings.name.slice(0, 22),
      },
    });
    return NextResponse.json({ url: pref.init_point, order: order.id });
  } catch (e) {
    console.error("checkout", e);
    return NextResponse.json({ error: "No pudimos iniciar el pago. Intenta de nuevo o pide por WhatsApp." }, { status: 500 });
  }
}
