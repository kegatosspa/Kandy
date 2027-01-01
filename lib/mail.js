import nodemailer from "nodemailer";
import { clp, siteUrl, DEFAULT_SETTINGS } from "./config";

export const mailReady = () => !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function transport() {
  const port = +process.env.SMTP_PORT || 465;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST, port, secure: port === 465, requireTLS: port !== 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 10000,
  });
}

async function send(db, order, { subject, intro, linkText }) {
  const { data: st } = await db.from("settings").select("data").eq("id", 1).maybeSingle();
  const s = { ...DEFAULT_SETTINGS, ...(st?.data || {}) };
  const link = `${siteUrl()}/ticket/${order.id}`;
  const list = order.items.map((i) => `${i.qty} x ${i.name}: ${clp(i.qty * i.unit)}`);
  const hi = `Hola ${order.customer.name}, ${intro}`;
  await transport().sendMail({
    from: { name: s.name, address: process.env.SMTP_USER }, to: { name: order.customer.name, address: order.customer.email },
    subject: `${subject} · ${s.name}`,
    text: `${hi}\n\n${list.join("\n")}\nTotal: ${clp(order.total)}\n\n${linkText}: ${link}`,
    html: `<p>${esc(hi)}</p><p>${list.map(esc).join("<br>")}<br><b>Total: ${clp(order.total)}</b></p><p><a href="${esc(link)}">${esc(linkText)}</a></p>`,
  });
}

// Ticket de la compra, con la boleta si ya está cargada.
export async function sendTicket(db, order) {
  if (!mailReady() || !order.customer?.email) return false;
  const { data: sale } = await db.from("sales").select("folio").eq("order_id", order.id).maybeSingle();
  const doc = sale?.folio ? `Boleta electrónica N° ${sale.folio}` : "Ticket de compra";
  await send(db, order, { subject: doc, intro: "gracias por tu compra.", linkText: `Ver ${doc}` });
  await db.from("sales").update({ sent_at: new Date().toISOString() }).eq("order_id", order.id);
  return true;
}

export async function sendDelivery(db, order) {
  if (!mailReady() || !order.customer?.email) return false;
  await send(db, order, {
    subject: "Tu pedido fue entregado", linkText: "Ver el detalle",
    intro: `tu pedido ${order.id.slice(0, 8).toUpperCase()} fue entregado${order.received_by ? ` y lo recibió ${order.received_by}` : ""}. ¡Gracias por tu compra!`,
  });
  await db.from("orders").update({ delivery_notice_at: new Date().toISOString() }).eq("id", order.id);
  return true;
}

// Avisa a los administradores: compra, despacho o entrega. Cada aviso sale una sola vez por pedido.
const STAFF = { compra: "Nueva compra", despacho: "Nuevo despacho", entrega: "Nueva entrega" };
export async function notifyStaff(db, orderId, kind) {
  if (!mailReady()) return false;
  const [{ data: o }, { data: team }] = await Promise.all([
    db.from("orders").select("*").eq("id", orderId).maybeSingle(),
    db.from("staff").select("email").eq("active", true).eq("notify", true),
  ]);
  if (!o || !team?.length) return false;
  const { error } = await db.from("notices").insert({ order_id: o.id, kind });
  if (error) { if (error.code === "23505") return false; throw error; }
  const c = o.customer, title = `${STAFF[kind]}: ${c.name}, ${clp(o.total)}`;
  const lines = [
    `Pedido ${o.id.slice(0, 8).toUpperCase()} (${o.channel})`,
    ...o.items.map((i) => `${i.qty} x ${i.name}`),
    `Total: ${clp(o.total)} (${o.paid_at ? "pagado" : "pago por confirmar"})`,
    `Cliente: ${[c.name, c.phone, c.email].filter(Boolean).join(", ")}`,
    (o.ship_address || c.address) && `Dirección: ${o.ship_address || c.address}`,
    kind !== "compra" && o.courier && `Lo lleva: ${o.courier}`,
    kind === "entrega" && `Entrega confirmada por ${o.delivered_by}${o.received_by ? `. Recibió ${o.received_by}` : ""}`,
  ].filter(Boolean);
  const link = `${siteUrl()}/admin`;
  try {
    await transport().sendMail({
      from: { name: "Tienda Ke Gatos", address: process.env.SMTP_USER }, to: process.env.SMTP_USER, bcc: team.map((t) => t.email), subject: title,
      text: `${title}\n\n${lines.join("\n")}\n\nAbrir el panel: ${link}`,
      html: `<p><b>${esc(title)}</b></p><p>${lines.map(esc).join("<br>")}</p><p><a href="${esc(link)}">Abrir el panel</a></p>`,
    });
  } catch (e) {
    await db.from("notices").delete().eq("order_id", o.id).eq("kind", kind); // se podrá reintentar
    throw e;
  }
  return true;
}
