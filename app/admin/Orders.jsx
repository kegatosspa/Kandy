"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { clp } from "@/lib/config";
import { autoBoleta, staffPost, waPhone } from "@/lib/api";
import { METHODS } from "./Admin";
import NewSale from "./NewSale";

const when = (d) => new Date(d).toLocaleString("es-CL", { dateStyle: "short", timeStyle: "short" });
const FILTERS = [["abiertos", "Por completar"], ["entregado", "Entregados"], ["todos", "Todos"]];
const isOpen = (o) => !["rechazado", "cancelado"].includes(o.status) && !(o.paid_at && o.delivered_at);

export default function Orders({ toast, site }) {
  const [list, setList] = useState(null);
  const [f, setF] = useState("abiertos");
  const load = async () => {
    const { data, error } = await supabase.from("orders").select("*").order("created_at", { ascending: false }).limit(300);
    if (error) return toast("No se pudieron cargar los pedidos");
    setList(data);
  };
  useEffect(() => { load(); }, []); // eslint-disable-line
  const shown = (list || []).filter((o) => f === "todos" || (f === "abiertos" ? isOpen(o) : o.status === "entregado"));
  return (<>
    <NewSale toast={toast} done={load} />
    <div className="bar" style={{ margin: "0 0 14px" }}>{FILTERS.map(([k, t]) => <button key={k} type="button" className="chip" aria-pressed={f === k} onClick={() => setF(k)}>{t}</button>)}</div>
    {!list ? <p>Cargando…</p> : !shown.length ? <div className="box"><p>No hay pedidos aquí.</p></div>
      : shown.map((o) => <Order key={o.id} o={o} toast={toast} load={load} site={site} />)}
  </>);
}

function Order({ o, toast, load, site }) {
  const c = o.customer || {};
  const home = String(c.delivery || "").startsWith("Despacho");
  const [method, setMethod] = useState(o.payment_method || "transferencia");
  const [ship, setShip] = useState({ ship_address: o.ship_address || c.address || "", courier: o.courier || "", courier_phone: o.courier_phone || "", tracking: o.tracking || "" });
  const [who, setWho] = useState(o.received_by || c.name || "");
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const dead = ["rechazado", "cancelado"].includes(o.status);
  const phone = waPhone(c.phone), ref = o.id.slice(0, 8).toUpperCase(), id = (k) => `${k}-${o.id}`;
  const link = `${site || (typeof location !== "undefined" ? location.origin : "")}/ticket/${o.id}`;
  const origin = link.slice(0, link.indexOf("/ticket/"));
  const riderText = `Hola${o.courier ? ` ${o.courier}` : ""}, este es el despacho ${ref}. Al entregarlo, confirma aquí: ${origin}/entrega/${o.delivery_token}`;
  const waText = `Hola ${c.name || ""}, tu pedido ${ref} fue entregado${o.received_by ? ` y lo recibió ${o.received_by}` : ""}. ¡Gracias por tu compra! Detalle: ${link}`;

  // "guard" evita que dos administradores registren el mismo paso a la vez
  async function save(row, msg, guard) {
    setBusy(true);
    let q = supabase.from("orders").update(row).eq("id", o.id);
    if (guard) q = q.is(guard, null);
    const { data, error } = await q.select("id");
    setBusy(false);
    toast(error ? "No se pudo guardar" : !data.length ? "Otro administrador ya lo registró" : msg); load();
    return !error && data.length > 0;
  }
  async function pay() {
    const ok = await save({ payment_method: method, paid_at: new Date().toISOString(), ...(["pendiente"].includes(o.status) ? { status: "pagado" } : {}) }, "Pago confirmado y venta registrada", "paid_at");
    if (ok && method !== "tarjeta") autoBoleta(o.id, toast);
  }
  async function send() {
    if (!ship.ship_address.trim()) return toast("Escribe la dirección de envío");
    if (await save({ ...ship, status: "enviado" }, "Envío registrado", "shipped_at")) staffPost("/api/aviso", { order: o.id, kind: "despacho" });
  }
  async function deliver() {
    const ok = await save({ status: "entregado", received_by: who.trim() || null }, "Entrega confirmada", "delivered_at");
    if (!ok) return;
    const { data } = await staffPost("/api/aviso", { order: o.id, kind: "entrega" });
    if (data?.client) { toast("Entrega confirmada. Le avisamos al cliente por correo"); load(); }
  }
  async function mail() {
    const r = await staffPost("/api/aviso", { order: o.id, kind: "entrega_cliente" });
    if (r.ok) { toast("Le avisamos al cliente por correo"); return load(); }
    toast(r.error || "No se pudo enviar el correo");
  }
  return (
    <div className="box order">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div><b>{c.name}</b> · {clp(o.total)} <span className={`st ${o.status}`}>{o.status}</span><br /><span className="note">{ref} · {when(o.created_at)} · {o.channel}</span></div>
        <div style={{ textAlign: "end" }}><span className="note">{c.email} {c.phone}</span>{phone && <><br /><a href={`https://wa.me/${phone}`} target="_blank" rel="noopener">Escribir por WhatsApp</a></>}</div>
      </div>
      <p>{(o.items || []).map((i) => `${i.qty} x ${i.name}`).join(", ")}{c.note && <><br /><span className="note">Comentario: {c.note}</span></>}</p>
      {dead ? <button type="button" className="sm ghost" disabled={busy} onClick={() => save({ status: "pendiente" }, "Pedido reabierto")}>Reabrir pedido</button> : <>
        <div className="steps">
          <section><h3>1. Pago</h3>
            {o.paid_at ? <p>{METHODS[o.payment_method || "transferencia"]}<br /><span className="note">{when(o.paid_at)} · {o.paid_by}</span></p> : <>
              <label htmlFor={id("m")}>Medio de pago</label><select id={id("m")} value={method} onChange={(e) => setMethod(e.target.value)}>{Object.entries(METHODS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
              <button type="button" className="sm" disabled={busy} onClick={pay}>Confirmar pago</button></>}
          </section>
          <section><h3>2. Envío</h3>
            {o.shipped_at ? <p>{o.ship_address}{(o.courier || o.tracking) && <><br />{[o.courier, o.tracking].filter(Boolean).join(" · ")}</>}<br /><span className="note">{when(o.shipped_at)} · {o.shipped_by}</span>
              {!o.delivered_at && <><br />{waPhone(o.courier_phone) ? <a className="btn sm wa" href={`https://wa.me/${waPhone(o.courier_phone)}?text=${encodeURIComponent(riderText)}`} target="_blank" rel="noopener">Enviar enlace al repartidor</a>
                : <a className="btn sm wa" href={`https://wa.me/?text=${encodeURIComponent(riderText)}`} target="_blank" rel="noopener">Compartir enlace de entrega</a>}</>}</p>
              : o.delivered_at || !home ? <p>{home ? "Sin envío registrado" : "Retiro en tienda"}</p> : <>
                <label htmlFor={id("a")}>Dirección</label><input id={id("a")} value={ship.ship_address} onChange={(e) => setShip({ ...ship, ship_address: e.target.value })} />
                <label htmlFor={id("c")}>Quién lo lleva</label><input id={id("c")} placeholder="Starken, reparto propio…" value={ship.courier} onChange={(e) => setShip({ ...ship, courier: e.target.value })} />
                <label htmlFor={id("cp")}>Celular del repartidor</label><input id={id("cp")} type="tel" value={ship.courier_phone} onChange={(e) => setShip({ ...ship, courier_phone: e.target.value })} />
                <label htmlFor={id("t")}>N° de seguimiento (opcional)</label><input id={id("t")} value={ship.tracking} onChange={(e) => setShip({ ...ship, tracking: e.target.value })} />
                <button type="button" className="sm" disabled={busy} onClick={send}>Registrar envío</button></>}
          </section>
          <section><h3>3. Entrega</h3>
            {o.delivered_at ? <>
              <p>{o.received_by ? `Recibió ${o.received_by}` : "Entregado"}<br /><span className="note">{when(o.delivered_at)} · {o.delivered_by}</span></p>
              <div className="row">
                {phone && <a className="btn sm wa" href={`https://wa.me/${phone}?text=${encodeURIComponent(waText)}`} target="_blank" rel="noopener" onClick={() => save({ delivery_notice_at: new Date().toISOString() }, "Abriendo WhatsApp")}>Avisar por WhatsApp</a>}
                {c.email && <button type="button" className="sm alt" disabled={busy} onClick={mail}>Avisar por correo</button>}
              </div>
              <span className="note">{o.delivery_notice_at ? `Cliente avisado el ${when(o.delivery_notice_at)}` : "Falta avisar al cliente"}</span></> : <>
              <label htmlFor={id("r")}>Quién recibió</label><input id={id("r")} value={who} onChange={(e) => setWho(e.target.value)} />
              <button type="button" className="sm" disabled={busy} onClick={deliver}>Confirmar entrega</button></>}
          </section>
        </div>
        <button type="button" className="sm ghost" disabled={busy} onClick={() => { if (!sure) { setSure(true); setTimeout(() => setSure(false), 3000); return; } save({ status: "cancelado" }, "Pedido cancelado"); }}>{sure ? "¿Seguro? Anula la venta y devuelve el stock" : "Cancelar pedido"}</button>
      </>}
    </div>
  );
}
