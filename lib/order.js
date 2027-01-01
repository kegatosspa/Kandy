import { finalPrice, DEFAULT_SETTINGS } from "./config";

const clean = (v, n = 200) => String(v ?? "").trim().slice(0, n);
export const isUuid = (s) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s || "");
export class OrderError extends Error { constructor(m, status = 400) { super(m); this.status = status; } }

// Valida lo que manda el navegador y calcula precios desde la base de datos, nunca desde el navegador.
export async function buildOrder(db, body) {
  const qty = {};
  for (const i of Array.isArray(body.items) ? body.items.slice(0, 100) : []) {
    const n = Math.floor(+i?.qty);
    if (isUuid(i?.id) && n > 0) qty[i.id] = (qty[i.id] || 0) + n;
  }
  const ids = Object.keys(qty);
  if (!ids.length) throw new OrderError("El carrito está vacío");
  if (ids.some((id) => qty[id] > 99)) throw new OrderError("Máximo 99 unidades por producto");
  const c = body.customer || {};
  const customer = {
    name: clean(c.name, 80), phone: clean(c.phone, 20), email: clean(c.email, 120).toLowerCase(),
    delivery: clean(c.delivery, 40), address: clean(c.address, 200), note: clean(c.note, 300), marketing: c.marketing === true,
  };
  if (!customer.name) throw new OrderError("Falta el nombre");

  const { data: prods, error } = await db.from("products").select("*").in("id", ids).eq("active", true);
  if (error) throw error;
  const items = ids.map((id) => {
    const p = prods.find((x) => x.id === id);
    if (!p) throw new OrderError("Un producto ya no está disponible", 409);
    if (p.stock < qty[id]) throw new OrderError(`Solo quedan ${p.stock} de ${p.name}`, 409);
    return { id, name: p.name, qty: qty[id], unit: finalPrice(p) };
  });
  const { data: st } = await db.from("settings").select("data").eq("id", 1).maybeSingle();
  const settings = { ...DEFAULT_SETTINGS, ...(st?.data || {}) };
  const ship = customer.delivery.startsWith("Despacho") ? Math.max(0, +settings.shippingCost || 0) : 0;
  return { customer, items, ship, settings, total: items.reduce((s, i) => s + i.unit * i.qty, 0) + ship };
}
