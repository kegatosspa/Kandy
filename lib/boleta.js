// Emite boletas electrónicas (tipo 39) con SimpleFactura, que las informa al SII.
const env = process.env;
const BASE = () => (env.SF_BASE_URL || "https://api.simplefactura.cl").replace(/\/$/, "");
const NEEDED = ["SF_USERNAME", "SF_PASSWORD", "SF_RUT", "SF_RAZON_SOCIAL", "SF_GIRO", "SF_DIRECCION", "SF_COMUNA"];
const branch = () => env.SF_SUCURSAL || "Casa Matriz";

// off = sin configurar; prueba = ambiente de certificación; real = boletas con validez
export const boletaMode = () => (NEEDED.some((k) => !env[k]) ? "off" : env.SF_AMBIENTE === "produccion" ? "real" : "prueba");

class Rejected extends Error {} // SimpleFactura respondió que no la emitió

async function call(path, body, token) {
  return fetch(BASE() + path, {
    method: "POST", body: JSON.stringify(body), signal: AbortSignal.timeout(20000),
    headers: { "Content-Type": "application/json", Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
}

async function login() {
  let r;
  try { r = await call("/token", { email: env.SF_USERNAME, password: env.SF_PASSWORD }); } catch { throw new Rejected("No hay conexión con SimpleFactura"); }
  const token = r.ok && (await r.json().catch(() => null))?.accessToken;
  if (!token) throw new Rejected("SimpleFactura no aceptó el usuario o la contraseña");
  return token;
}

export function buildBoleta(order, sale, today) {
  const lines = order.items.map((i) => ({ name: i.name, qty: i.qty, unit: i.unit }));
  const ship = sale.total - lines.reduce((t, l) => t + l.qty * l.unit, 0);
  if (ship > 0) lines.push({ name: "Despacho", qty: 1, unit: ship });
  const c = order.customer || {};
  return {
    Documento: {
      Encabezado: {
        IdDoc: { TipoDTE: 39, FchEmis: today, FchVenc: today, IndServicioBoleta: 3 },
        Emisor: { RUTEmisor: env.SF_RUT, RznSocEmisor: env.SF_RAZON_SOCIAL, GiroEmisor: env.SF_GIRO, DirOrigen: env.SF_DIRECCION, CmnaOrigen: env.SF_COMUNA },
        // RUT genérico del SII para ventas a consumidor final
        Receptor: { RUTRecep: "66666666-6", RznSocRecep: (c.name || "Cliente").slice(0, 100), DirRecep: (c.address || "").slice(0, 70), CmnaRecep: "", CiudadRecep: "", CorreoRecep: "" },
        Totales: { MntNeto: sale.net, IVA: sale.iva, MntTotal: sale.total },
      },
      Detalle: lines.map((l, n) => ({ NroLinDet: n + 1, NmbItem: l.name.slice(0, 80), CdgItem: [], QtyItem: l.qty, UnmdItem: "un", PrcItem: l.unit, MontoItem: l.qty * l.unit })),
    },
    Observaciones: `Pedido ${order.id.slice(0, 8).toUpperCase()}`,
  };
}

// Emite la boleta de una venta. "force" reintenta una que quedó por revisar.
export async function emitBoleta(db, orderId, { force = false } = {}) {
  const mode = boletaMode();
  if (mode === "off") return { ok: false, off: true, error: "Falta configurar SimpleFactura" };
  const real = mode === "real";
  // Reserva la venta: dos avisos o dos administradores a la vez no pueden emitir dos boletas.
  // Solo gana quien encuentra "doc_at" igual a como lo leyó.
  const { data: v, error } = await db.from("sales").select("*").eq("order_id", orderId).maybeSingle();
  if (error) throw error;
  const stuck = v?.doc_status === "emitiendo" && Date.now() - new Date(v.doc_at) > 120000; // quedó a medias
  const free = !v?.doc_status || v.doc_status === "error" || (force && (v.doc_status === "revisar" || stuck));
  const none = { ok: false, skipped: true, error: "Esta venta no tiene una boleta por emitir" };
  if (!v || v.status !== "vigente" || v.doc_type !== "boleta" || v.folio || !free) return none;
  const claim = db.from("sales").update({ doc_status: "emitiendo", doc_error: null, doc_at: new Date().toISOString() }).eq("id", v.id).is("folio", null);
  const { data: got, error: ce } = await (v.doc_at ? claim.eq("doc_at", v.doc_at) : claim.is("doc_at", null)).select("id");
  if (ce) throw ce;
  if (!got.length) return none;
  const sale = v, set = (row) => db.from("sales").update(row).eq("id", sale.id);
  try {
    const { data: order, error: oe } = await db.from("orders").select("*").eq("id", orderId).single();
    if (oe) throw new Rejected("No se pudo leer el pedido");
    const token = await login();
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(new Date());
    const r = await call(`/invoiceV2/${encodeURIComponent(branch())}`, buildBoleta(order, sale, today), token);
    const text = await r.text();
    let j = null; try { j = JSON.parse(text); } catch {}
    if (r.status >= 400 && r.status < 500) {
      const why = Array.isArray(j?.errors) ? j.errors.join(". ") : j?.message;
      throw new Rejected(String(why || `SimpleFactura rechazó la boleta (${r.status})`).slice(0, 300));
    }
    const folio = j?.data?.folio;
    if (!r.ok || !folio) throw new Error(`Respuesta inesperada de SimpleFactura (${r.status})`);
    if (!real) { await set({ doc_status: null }); return { ok: true, test: true, folio }; }
    const { error: fe } = await set({ folio: String(folio), doc_status: null });
    if (fe) throw new Error(`Se emitió la boleta N° ${folio}, pero no se pudo guardar. Anótala a mano`);
    await savePdf(db, sale, folio, token).catch(async (e) => { console.error("pdf", e); await set({ doc_error: "Boleta emitida, pero sin PDF. Revísala en SimpleFactura y súbelo aquí." }); });
    return { ok: true, folio };
  } catch (e) {
    const sure = e instanceof Rejected;
    console.error("boleta", e);
    const msg = sure ? e.message : e.message?.startsWith("Se emitió") ? e.message : "No sabemos si la boleta salió. Búscala en SimpleFactura antes de reintentar.";
    await set({ doc_status: sure ? "error" : "revisar", doc_error: msg });
    return { ok: false, error: msg };
  }
}

async function savePdf(db, sale, folio, token) {
  const r = await call("/dte/pdf", {
    credenciales: { rutEmisor: env.SF_RUT, nombreSucursal: branch() },
    dteReferenciadoExterno: { folio, codigoTipoDte: 39, ambiente: 1 },
  }, token);
  const pdf = Buffer.from(await r.arrayBuffer());
  if (!r.ok || pdf.subarray(0, 4).toString() !== "%PDF") throw new Error(`PDF no disponible (${r.status})`);
  const path = `${sale.order_id}/boleta-${folio}.pdf`;
  const { error } = await db.storage.from("boletas").upload(path, pdf, { contentType: "application/pdf", upsert: true });
  if (error) throw error;
  await db.from("sales").update({ doc_path: path }).eq("id", sale.id);
}
