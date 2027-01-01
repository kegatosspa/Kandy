"use client";
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { clp, finalPrice } from "@/lib/config";
import { autoBoleta, staffPost } from "@/lib/api";
import { METHODS, useProducts } from "./Admin";

const BLANK = { name: "", phone: "", email: "", marketing: false, address: "" };

// Venta en persona o acordada fuera de la web: queda pagada y registrada de inmediato.
export default function NewSale({ toast, done }) {
  const [list, reload] = useProducts();
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState({});
  const [c, setC] = useState(BLANK);
  const [method, setMethod] = useState("efectivo");
  const [home, setHome] = useState(false);
  const [busy, setBusy] = useState(false);
  const items = list.filter((p) => qty[p.id] > 0).map((p) => ({ id: p.id, name: p.name, qty: qty[p.id], unit: finalPrice(p) }));
  const total = items.reduce((t, i) => t + i.qty * i.unit, 0);
  const set = (k) => (e) => setC({ ...c, [k]: e.target.value });

  async function save() {
    if (!items.length) return toast("Agrega al menos un producto");
    if (c.marketing && !c.phone.trim() && !c.email.trim()) return toast("Para enviarle promociones falta teléfono o correo");
    if (home && !c.address.trim()) return toast("Escribe la dirección de envío");
    setBusy(true);
    const now = new Date().toISOString();
    const { data, error } = await supabase.from("orders").insert({
      customer: { name: c.name.trim() || "Cliente", phone: c.phone.trim(), email: c.email.trim().toLowerCase(), marketing: c.marketing, delivery: home ? "Despacho a domicilio" : "Retiro en tienda", address: home ? c.address.trim() : "" },
      items, total, paid_at: now, ...(home ? { status: "pagado" } : { status: "entregado", delivered_at: now }), channel: "tienda", payment_method: method,
    }).select("id").single();
    setBusy(false);
    if (error) return toast("No se pudo registrar: " + error.message);
    staffPost("/api/aviso", { order: data.id, kind: "compra" });
    if (method !== "tarjeta") autoBoleta(data.id, toast);
    toast("Venta registrada"); setQty({}); setC(BLANK); setHome(false); setOpen(false); reload(); done();
  }
  if (!open) return <p><button type="button" onClick={() => setOpen(true)}>Registrar venta en tienda</button></p>;
  return (
    <div className="box">
      <h2 style={{ fontSize: 26 }}>Registrar venta en tienda</h2>
      <div className="two">
        {list.filter((p) => p.active).map((p) => (
          <div key={p.id}><label htmlFor={"q-" + p.id}>{p.name} · {clp(finalPrice(p))} · quedan {p.stock}</label>
            <input id={"q-" + p.id} type="number" min="0" max={p.stock} value={qty[p.id] || ""} placeholder="0"
              onChange={(e) => setQty({ ...qty, [p.id]: Math.min(p.stock, Math.max(0, Math.floor(+e.target.value || 0))) })} /></div>
        ))}
      </div>
      <div className="two">
        <div><label htmlFor="ns-n">Cliente (opcional)</label><input id="ns-n" value={c.name} onChange={set("name")} /></div>
        <div><label htmlFor="ns-t">Teléfono (para enviar la boleta)</label><input id="ns-t" type="tel" value={c.phone} onChange={set("phone")} /></div>
        <div><label htmlFor="ns-e">Correo (para enviar la boleta)</label><input id="ns-e" type="email" value={c.email} onChange={set("email")} /></div>
        <div><label htmlFor="ns-m">Medio de pago</label><select id="ns-m" value={method} onChange={(e) => setMethod(e.target.value)}>{Object.entries(METHODS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></div>
        <div><label htmlFor="ns-d">Entrega</label><select id="ns-d" value={home ? "1" : ""} onChange={(e) => setHome(!!e.target.value)}><option value="">Se lo lleva ahora</option><option value="1">Despacho a domicilio</option></select></div>
        {home && <div><label htmlFor="ns-a">Dirección y comuna</label><input id="ns-a" value={c.address} onChange={set("address")} /></div>}
      </div>
      <label className="check" htmlFor="ns-k"><input id="ns-k" type="checkbox" checked={c.marketing} onChange={(e) => setC({ ...c, marketing: e.target.checked })} /><span>El cliente aceptó recibir ofertas y productos nuevos</span></label>
      <div className="tot" style={{ margin: "12px 0" }}><span>Total</span><span>{clp(total)}</span></div>
      <div className="row" style={{ maxWidth: 480 }}><button type="button" onClick={save} disabled={busy}>Guardar venta</button><button type="button" className="ghost" onClick={() => setOpen(false)}>Cerrar</button></div>
    </div>
  );
}
