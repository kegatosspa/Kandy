export const DEFAULT_SETTINGS = {
  name: "Ke Gatos",
  promo: "Despacho a todo Chile · Pide por WhatsApp",
  heroTitle: "Todo lo que tu gato ama, en un solo lugar",
  heroText: "Alimento, arena, juguetes y rascadores con despacho rápido. Arma tu pedido y paga online o coordínalo por WhatsApp.",
  offersTitle: "Ofertas de la semana",
  footerText: "Tienda de productos para gatos. Atendemos por WhatsApp e Instagram.",
  whatsapp: "56961535795",
  instagram: "ke.gatos",
  email: "ventas@kegatos.cl",
  shipping: "Despacho en 24 a 72 horas hábiles.",
  shippingCost: 0,
  bank: "",
  primary: "#f28c28",
  accent: "#0f8b8d",
};
export const clp = (n) => "$" + Math.round(+n || 0).toLocaleString("es-CL");
export const finalPrice = (p) => (p.offer_price && p.offer_price < p.price ? p.offer_price : p.price);
export const waNumber = (s) => String(s?.whatsapp || "").replace(/\D/g, "");
export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");
// El enlace del repartidor vence 30 días después del envío
export const linkLimit = () => new Date(Date.now() - 30 * 864e5).toISOString();
