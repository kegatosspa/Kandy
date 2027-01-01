"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { clp } from "@/lib/config";
import { downloadCsv } from "@/lib/csv";
import { staffPost, waPhone as wa } from "@/lib/api";
import { METHODS } from "./Admin";

const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };

export default function Sales({ toast, site }) {
  const [month, setMonth] = useState(thisMonth);
  const [list, setList] = useState(null);
  const [mode, setMode] = useState("off"); // off | prueba | real
  useEffect(() => { staffPost("/api/boleta", {}).then((r) => setMode(r.data?.mode || "off")); }, []);
  const base = site || (typeof location !== "undefined" ? location.origin : "");

  async function load() {
    const [y, m] = month.split("-").map(Number);
    if (!y || !m) return;
    const all = [];
    for (let from = 0; ; from += 1000) { // Supabase entrega hasta 1000 filas por consulta
      const { data, error } = await supabase.from("sales").select("*, orders(customer, paid_by)")
        .gte("sold_at", new Date(y, m - 1, 1).toISOString()).lt("sold_at", new Date(y, m, 1).toISOString())
        .order("sold_at", { ascending: false }).order("id").range(from, from + 999);
      if (error) { toast("No se pudieron cargar las ventas"); return; }
      all.push(...data);
      if (data.length < 1000) break;
    }
    setList(all);
  }
  useEffect(() => { load(); }, [month]); // eslint-disable-line

  const ok = (list || []).filter((v) => v.status === "vigente");
  const sum = (k, l = ok) => l.reduce((t, v) => t + (v[k] || 0), 0);
  const withCost = ok.filter((v) => v.cost != null);
  const missing = ok.length - withCost.length;
  const pending = ok.filter((v) => v.doc_type === "boleta" && !v.folio).length;

  function csv() {
    downloadCsv(`ventas-${month}.csv`, [
      ["Fecha", "Pedido", "Canal", "Cliente", "Correo", "Teléfono", "Productos", "Medio de pago", "Documento", "Folio", "Neto", "IVA", "Total", "Costo neto", "Ganancia", "Estado", "Confirmó el pago"],
      ...list.map((v) => { const c = v.orders?.customer || {}; return [new Date(v.sold_at).toLocaleString("es-CL"), v.order_id.slice(0, 8).toUpperCase(), v.channel, c.name, c.email, wa(c.phone),
        v.items.map((i) => `${i.qty} x ${i.name}`).join(", "), METHODS[v.payment_method] || v.payment_method, v.doc_type, v.folio, v.net, v.iva, v.total, v.cost ?? "", v.cost == null ? "" : v.net - v.cost, v.status, v.orders?.paid_by]; }),
    ]);
  }

  return (<>
    <div className="row" style={{ maxWidth: 480, marginBottom: 16 }}>
      <div><label htmlFor="vm">Mes</label><input id="vm" type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></div>
      <button type="button" className="ghost" style={{ alignSelf: "end" }} disabled={!list?.length} onClick={csv}>Descargar planilla</button>
    </div>
    <div className="tiles">
      <div>Ventas<b>{clp(sum("total"))}</b><span className="note">{ok.length} en el mes</span></div>
      <div>IVA<b>{clp(sum("iva"))}</b><span className="note">incluido en las ventas</span></div>
      <div>Ganancia<b>{clp(sum("net", withCost) - sum("cost", withCost))}</b><span className="note">{missing ? `sin contar ${missing} sin costo cargado` : "venta sin IVA menos costo"}</span></div>
      <div>Boletas por emitir<b>{pending}</b><span className="note">efectivo, transferencia u otros</span></div>
    </div>
    <div className="box">
      <p className="note">{mode === "real" ? "Las boletas se emiten solas al confirmar el pago. " : mode === "prueba" ? "SimpleFactura está en modo de prueba: emite aún las boletas a mano. " : ""}Para emitir a mano, usa el <a href="https://www.sii.cl" target="_blank" rel="noopener">SII</a> y anota aquí el número. Las ventas con tarjeta usan el comprobante de pago como boleta, si así lo declaraste en el SII.</p>
      {!list ? <p>Cargando…</p> : !list.length ? <p>No hay ventas en este mes.</p> :
        <table className="stack"><thead><tr><th>Fecha</th><th>Cliente</th><th>Productos</th><th>Total</th><th>Ganancia</th><th>Boleta</th><th>Enviar</th></tr></thead><tbody>
          {list.map((v) => <Row key={v.id} v={v} base={base} toast={toast} load={load} mode={mode} />)}
        </tbody></table>}
    </div>
  </>);
}

function Row({ v, base, toast, load, mode }) {
  const [folio, setFolio] = useState(v.folio || "");
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const c = v.orders?.customer || {};
  const link = `${base}/ticket/${v.order_id}`;
  const text = `Hola ${c.name || ""}, gracias por tu compra. ${v.folio ? `Aquí está tu boleta N° ${v.folio}` : "Aquí está tu ticket"}: ${link}`;
  const live = v.status === "vigente";

  async function save(row, msg) {
    const { error } = await supabase.from("sales").update(row).eq("id", v.id);
    toast(error ? "No se pudo guardar" : msg); load();
  }
  async function upload(file) {
    if (!file) return;
    if (file.type !== "application/pdf") return toast("El archivo debe ser PDF");
    const path = `${v.order_id}/${Date.now()}.pdf`;
    const { error } = await supabase.storage.from("boletas").upload(path, file, { contentType: "application/pdf" });
    if (error) return toast("No se pudo subir el PDF");
    await save({ doc_path: path }, "PDF guardado");
  }
  async function emit() {
    // En prueba, o si no se sabe si salió, pide confirmar
    if ((mode === "prueba" || v.doc_status === "revisar" || v.doc_status === "emitiendo") && !sure) { setSure(true); setTimeout(() => setSure(false), 5000); return; }
    setBusy(true); setSure(false);
    const r = await staffPost("/api/boleta", { order: v.order_id, force: ["revisar", "emitiendo"].includes(v.doc_status) });
    setBusy(false);
    toast(r.ok ? (r.data.test ? `Boleta de prueba N° ${r.data.folio}, sin validez` : `Boleta N° ${r.data.folio} emitida`) : r.error || "No se pudo emitir la boleta");
    load();
  }
  async function mail() {
    setBusy(true);
    const r = await staffPost("/api/aviso", { order: v.order_id, kind: "ticket" });
    setBusy(false);
    if (r.ok) { toast("Correo enviado"); return load(); }
    // Sin correo automático configurado, abre el programa de correo con el mensaje listo
    if (r.status === 503) { location.href = `mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent("Tu compra en Ke Gatos")}&body=${encodeURIComponent(text)}`; return; }
    toast(r.error || "No se pudo enviar el correo");
  }
  return (
    <tr>
      <td>{new Date(v.sold_at).toLocaleString("es-CL", { dateStyle: "short", timeStyle: "short" })}<br /><span className="note">{v.order_id.slice(0, 8).toUpperCase()} · {v.channel}</span></td>
      <td><b>{c.name}</b><br /><span className="note">{c.email} {c.phone}</span></td>
      <td>{v.items.map((i) => `${i.qty} x ${i.name}`).join(", ")}</td>
      <td>{clp(v.total)}<br /><span className="note">{METHODS[v.payment_method] || v.payment_method}</span></td>
      <td>{v.cost == null ? <span className="note">Falta costo</span> : clp(v.net - v.cost)}</td>
      <td>{!live ? <><span className="st anulada">anulada</span>{v.folio && <p className="note">Tenía la boleta {v.folio}: emite una nota de crédito en el SII.</p>}</> : <>
        <select aria-label="Documento" value={v.doc_type} onChange={(e) => save({ doc_type: e.target.value }, "Documento cambiado")}><option value="boleta">Boleta</option><option value="voucher">Comprobante de tarjeta</option></select>
        {v.doc_error && <p className="err" style={{ fontSize: 13, margin: "6px 0" }}>{v.doc_error}</p>}
        {mode !== "off" && v.doc_type === "boleta" && !v.folio && <button type="button" className="sm" style={{ marginTop: 6 }} disabled={busy} onClick={emit}>
          {busy ? "Emitiendo…" : sure ? (mode === "prueba" ? "¿SimpleFactura está en certificación? Confirmar" : "Ya revisé, no salió. Emitir") : mode === "prueba" ? "Probar boleta" : v.doc_status ? "Reintentar" : "Emitir boleta"}</button>}
        <div className="row" style={{ marginTop: 6 }}><input aria-label="Número de boleta" placeholder="N° boleta" inputMode="numeric" value={folio} onChange={(e) => setFolio(e.target.value.replace(/\D/g, ""))} />
          {folio !== (v.folio || "") && <button type="button" className="sm" onClick={() => save({ folio: folio || null, ...(folio ? { doc_type: "boleta" } : {}) }, "Boleta guardada")}>Guardar</button>}</div>
        <label className="note" htmlFor={"pdf-" + v.id}>{v.doc_path ? "PDF cargado. Cambiar:" : "PDF de la boleta"}</label><input id={"pdf-" + v.id} type="file" accept="application/pdf" onChange={(e) => upload(e.target.files[0])} />
      </>}</td>
      <td>{live && <div className="row">
        {wa(c.phone) && <a className="btn sm wa" href={`https://wa.me/${wa(c.phone)}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener" onClick={() => save({ sent_at: new Date().toISOString() }, "Abriendo WhatsApp")}>WhatsApp</a>}
        {c.email && <button type="button" className="sm alt" disabled={busy} onClick={mail}>Correo</button>}
        <a className="btn sm ghost" href={link} target="_blank" rel="noopener">Ver ticket</a>
      </div>}{v.sent_at && <span className="note">Enviado {new Date(v.sent_at).toLocaleDateString("es-CL")}</span>}</td>
    </tr>
  );
}
