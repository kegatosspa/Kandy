"use client";
import { useEffect, useMemo, useState } from "react";
import { Pic, HeroCat, Logo } from "./Art";
import { clp, finalPrice, waNumber } from "@/lib/config";

export function shareMessage(settings, list, site) {
  const lines = list.map((p) => `• ${p.name}: ahora ${clp(finalPrice(p))} (antes ${clp(p.price)})`);
  return `Ofertas ${settings.name}\n\n${lines.join("\n")}\n\n${site ? `Compra aquí: ${site}/#ofertas\n` : ""}Pide por WhatsApp: https://wa.me/${waNumber(settings)}${settings.instagram ? `\nInstagram: @${settings.instagram}` : ""}`;
}

export default function Store({ settings: s, products, site }) {
  const [cart, setCart] = useState({});
  const [open, setOpen] = useState(false);
  const [cat, setCat] = useState("Todo");
  const [q, setQ] = useState("");
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [f, setF] = useState({ name: "", phone: "", email: "", delivery: "Despacho a domicilio", address: "", note: "", marketing: false });
  const [orderId, setOrderId] = useState("");

  useEffect(() => { try { setCart(JSON.parse(localStorage.getItem("kgCart") || "{}")); } catch {} }, []);
  useEffect(() => { try { localStorage.setItem("kgCart", JSON.stringify(cart)); } catch {} }, [cart]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 2200); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { const k = (e) => e.key === "Escape" && setOpen(false); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);

  // Un id por pedido: si cambia el carrito o los datos, es un pedido nuevo
  useEffect(() => { setOrderId(crypto.randomUUID()); }, [cart, f]);

  const byId = useMemo(() => Object.fromEntries(products.map((p) => [p.id, p])), [products]);
  const lines = Object.entries(cart).filter(([id]) => byId[id]).map(([id, qty]) => ({ p: byId[id], qty }));
  const ship = f.delivery.startsWith("Despacho") ? +s.shippingCost || 0 : 0;
  const sub = lines.reduce((t, l) => t + l.qty * finalPrice(l.p), 0);
  const count = lines.reduce((t, l) => t + l.qty, 0);
  const cats = ["Todo", "Ofertas", ...new Set(products.map((p) => p.category).filter(Boolean))];
  const offers = products.filter((p) => finalPrice(p) < p.price);
  const shown = products.filter((p) =>
    (cat === "Todo" || (cat === "Ofertas" ? finalPrice(p) < p.price : p.category === cat)) &&
    (!q || `${p.name} ${p.description}`.toLowerCase().includes(q.toLowerCase())));
  const wa = waNumber(s);

  const add = (p) => {
    if ((cart[p.id] || 0) >= p.stock) return setToast("No hay más stock");
    setCart({ ...cart, [p.id]: (cart[p.id] || 0) + 1 });
    if (!open) setToast("Agregado: " + p.name);
  };
  const sub1 = (id) => { const c = { ...cart }; c[id]--; if (c[id] <= 0) delete c[id]; setCart(c); };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const waMsg = `Hola ${s.name}, quiero hacer este pedido (${orderId.slice(0, 8).toUpperCase()}):\n${lines.map((l) => `• ${l.qty} x ${l.p.name} = ${clp(l.qty * finalPrice(l.p))}`).join("\n")}${ship ? `\nDespacho: ${clp(ship)}` : ""}\nTotal: ${clp(sub + ship)}\n\nNombre: ${f.name}\nEntrega: ${f.delivery}${f.delivery.startsWith("Despacho") ? `\nDirección: ${f.address}` : ""}${f.note ? `\nComentario: ${f.note}` : ""}`;
  const mailOk = /^\S+@\S+\.\S+$/.test(f.email.trim()), phoneOk = f.phone.replace(/\D/g, "").length >= 9;
  const waOk = lines.length && f.name.trim() && (mailOk || phoneOk);

  function sendWa(e) {
    setErr("");
    if (!waOk) {
      e.preventDefault();
      return setErr(!lines.length ? "Agrega productos primero." : !f.name.trim() ? "Escribe tu nombre." : "Escribe tu teléfono (9 dígitos) o tu correo, para enviarte la boleta.");
    }
    // Guarda el pedido sin frenar la apertura de WhatsApp
    fetch("/api/pedido", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: orderId, items: lines.map((l) => ({ id: l.p.id, qty: l.qty })), customer: f }) }).catch(() => {});
  }

  async function pay() {
    setErr("");
    if (!lines.length) return setErr("Agrega productos primero.");
    if (!f.name.trim() || !mailOk) return setErr("Escribe tu nombre y un correo válido.");
    if (f.delivery.startsWith("Despacho") && !f.address.trim()) return setErr("Escribe la dirección de despacho.");
    setBusy(true);
    try {
      const r = await fetch("/api/checkout", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: lines.map((l) => ({ id: l.p.id, qty: l.qty })), customer: f }) });
      const j = await r.json();
      if (!r.ok || !j.url) throw new Error(j.error || "No pudimos iniciar el pago.");
      location.href = j.url;
    } catch (e) { setErr(e.message); setBusy(false); }
  }

  return (
    <>
      <header><div className="wrap">
        <a className="logo" href="#inicio"><Logo /><span>{s.name}</span></a>
        <nav>
          <a className="btn" href="#ofertas">Ofertas</a>
          {s.instagram && <a className="btn" href={`https://instagram.com/${encodeURIComponent(s.instagram)}`} target="_blank" rel="noopener">Instagram</a>}
          <button type="button" onClick={() => setOpen(true)}>Carrito <span className="count">{count}</span></button>
        </nav>
      </div></header>

      <main>
        {s.promo && <div className="promo">{s.promo}</div>}
        <section className="hero" id="inicio"><div className="wrap">
          <div>
            <h1>{s.heroTitle}</h1>
            <p>{s.heroText}</p>
            <div className="row" style={{ maxWidth: 420 }}>
              <a className="btn" href="#catalogo">Ver productos</a>
              <a className="btn wa" href={`https://wa.me/${wa}?text=${encodeURIComponent(`Hola ${s.name}, quiero hacer una consulta.`)}`} target="_blank" rel="noopener" style={{ background: "#1fa855", color: "#fff" }}>Escríbenos</a>
            </div>
          </div>
          <HeroCat />
        </div></section>

        <section id="catalogo"><div className="wrap">
          <div className="bar">
            {cats.map((c) => <button key={c} type="button" className="chip" aria-pressed={c === cat} onClick={() => setCat(c)}>{c}</button>)}
            <input type="search" placeholder="Buscar producto" aria-label="Buscar producto" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="grid">
            {shown.length ? shown.map((p) => {
              const off = finalPrice(p) < p.price, out = p.stock <= 0;
              return (
                <article className="card" id={`prod-${p.id}`} key={p.id}>
                  <div className="ph"><Pic p={p} />{off && <span className="tag">-{Math.round(100 - (finalPrice(p) / p.price) * 100)}%</span>}</div>
                  <div className="b">
                    <h3>{p.name}</h3><p>{p.description}</p>
                    <div className="price">{clp(finalPrice(p))}{off && <s>{clp(p.price)}</s>}</div>
                    <button type="button" disabled={out} style={out ? { opacity: 0.5 } : null} onClick={() => add(p)}>{out ? "Sin stock" : "Agregar al carrito"}</button>
                  </div>
                </article>
              );
            }) : <p>No encontramos productos con ese filtro.</p>}
          </div>
        </div></section>

        <section className="offers" id="ofertas"><div className="wrap">
          <h2>{s.offersTitle}</h2>
          {!offers.length && <p>Pronto tendremos ofertas nuevas.</p>}
          <div className="ofl">
            {offers.map((p) => (
              <div className="of" key={p.id}>
                <b>{p.name}</b>
                <span>{clp(finalPrice(p))} <s style={{ opacity: 0.75 }}>{clp(p.price)}</s></span>
                <div className="row">
                  <button type="button" onClick={() => add(p)}>Agregar</button>
                  <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(shareMessage(s, [p], site))}`} target="_blank" rel="noopener">Compartir</a>
                </div>
              </div>
            ))}
          </div>
        </div></section>
      </main>

      <footer><div className="wrap">
        <div><h3>{s.name}</h3><p style={{ maxWidth: "28em" }}>{s.footerText}</p></div>
        <div><p><b>WhatsApp:</b> +{wa}<br /><b>Instagram:</b> <a href={`https://instagram.com/${encodeURIComponent(s.instagram || "")}`} target="_blank" rel="noopener">@{s.instagram}</a>{s.email && <><br /><b>Correo:</b> <a href={`mailto:${s.email}`}>{s.email}</a></>}</p><p>{s.shipping}</p><p><a href="/privacidad">Política de privacidad</a></p></div>
      </div></footer>

      <div className={`drawer${open ? " on" : ""}`} role="dialog" aria-modal="true" aria-label="Carrito" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
        <div className="panel">
          <div className="row" style={{ justifyContent: "space-between" }}><h2 style={{ fontSize: 30, flex: "none" }}>Tu pedido</h2><button className="ghost" type="button" style={{ flex: "none" }} onClick={() => setOpen(false)}>Cerrar</button></div>
          <div>
            {lines.length ? lines.map(({ p, qty }) => (
              <div className="li" key={p.id}>
                <div className="ph"><Pic p={p} /></div>
                <div><b>{p.name}</b><br /><span className="note">{clp(finalPrice(p))} c/u</span></div>
                <div className="qty"><button type="button" aria-label="Quitar uno" onClick={() => sub1(p.id)}>−</button><span>{qty}</span><button type="button" aria-label="Agregar uno" onClick={() => add(p)}>+</button></div>
              </div>
            )) : <p>Tu carrito está vacío.</p>}
          </div>
          {ship > 0 && <div className="row" style={{ justifyContent: "space-between" }}><span>Despacho</span><span style={{ flex: "none" }}>{clp(ship)}</span></div>}
          <div className="tot"><span>Total</span><span>{clp(sub + ship)}</span></div>
          <form onSubmit={(e) => { e.preventDefault(); pay(); }}>
            <label htmlFor="kName">Tu nombre</label><input id="kName" autoComplete="name" value={f.name} onChange={set("name")} />
            <label htmlFor="kMail">Correo (para tu ticket o boleta)</label><input id="kMail" type="email" autoComplete="email" value={f.email} onChange={set("email")} />
            <label htmlFor="kPhone">Teléfono</label><input id="kPhone" type="tel" autoComplete="tel" value={f.phone} onChange={set("phone")} />
            <label htmlFor="kDel">Entrega</label><select id="kDel" value={f.delivery} onChange={set("delivery")}><option>Despacho a domicilio</option><option>Retiro en tienda</option></select>
            {f.delivery.startsWith("Despacho") && <><label htmlFor="kAddr">Dirección y comuna</label><input id="kAddr" autoComplete="street-address" value={f.address} onChange={set("address")} /></>}
            <label htmlFor="kNote">Comentario</label><input id="kNote" value={f.note} onChange={set("note")} />
            <label className="check" htmlFor="kMk"><input id="kMk" type="checkbox" checked={f.marketing} onChange={(e) => setF({ ...f, marketing: e.target.checked })} /><span>Quiero recibir ofertas y productos nuevos por correo o WhatsApp. Puedo darme de baja cuando quiera.</span></label>
            <p className="note">Usamos tus datos para tu pedido y tu boleta. <a href="/privacidad" target="_blank">Política de privacidad</a></p>
            {err && <p className="err" role="alert">{err}</p>}
            <button type="submit" className="alt" style={{ width: "100%", marginTop: 14 }} disabled={busy}>{busy ? "Abriendo Mercado Pago…" : `Pagar ${clp(sub + ship)} con Mercado Pago`}</button>
          </form>
          <a className="btn wa" style={{ opacity: waOk ? 1 : 0.5 }} href={`https://wa.me/${wa}?text=${encodeURIComponent(waMsg)}`} target="_blank" rel="noopener"
            onClick={sendWa}>O enviar pedido por WhatsApp</a>
          <p className="note">Pagas seguro en Mercado Pago con tarjeta, débito o transferencia. Si prefieres, envía el pedido por WhatsApp y lo coordinamos.</p>
        </div>
      </div>
      {toast && <div className="toast" role="status" style={{ display: "block" }}>{toast}</div>}
    </>
  );
}
