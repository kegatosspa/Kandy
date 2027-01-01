"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { DEFAULT_SETTINGS, clp, finalPrice } from "@/lib/config";
import { Pic } from "@/components/Art";
import { shareMessage } from "@/components/Store";

const EMPTY = { id: null, name: "", category: "", price: "", offer_price: "", stock: "", active: true, description: "", image_url: null, sort: 0 };
const STATUS = ["pendiente", "pagado", "enviado", "rechazado", "cancelado"];
const FIELDS = [
  ["name", "Nombre de la tienda"], ["promo", "Franja superior (aviso)"], ["heroTitle", "Título principal"], ["offersTitle", "Título de ofertas"],
  ["heroText", "Texto de portada", "area"], ["footerText", "Texto del pie (quiénes somos)", "area"],
  ["whatsapp", "WhatsApp (con código país, ej. 56912345678)"], ["instagram", "Usuario de Instagram (sin @)"], ["email", "Correo de contacto", "email"],
  ["shipping", "Texto de despacho"], ["shippingCost", "Costo de despacho (CLP, 0 = gratis o por coordinar)", "number"],
  ["primary", "Color principal", "color"], ["accent", "Color secundario", "color"],
];

export default function Admin({ site }) {
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState("prod");
  const [toast, setToast] = useState("");
  useEffect(() => {
    if (!supabase) return setReady(true);
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 2500); return () => clearTimeout(t); }, [toast]);

  if (!supabase) return <main className="center"><p>Falta configurar Supabase (ver README).</p></main>;
  if (!ready) return <main className="center"><p>Cargando…</p></main>;
  if (!session) return <Login />;

  return (
    <main className="admin"><div className="wrap">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1 style={{ fontSize: 40, flex: "none" }}>Panel de la tienda</h1>
        <div className="row" style={{ flex: "none" }}><a className="btn ghost" href="/" target="_blank">Ver tienda</a><button className="ghost" onClick={() => supabase.auth.signOut()}>Salir</button></div>
      </div>
      <p className="note">Los cambios aparecen en la tienda en menos de un minuto.</p>
      <div className="tabs">
        {[["prod", "Productos"], ["ped", "Pedidos"], ["dif", "Difundir ofertas"], ["conf", "Textos, colores y contacto"]].map(([k, t]) =>
          <button key={k} className="chip" aria-pressed={tab === k} onClick={() => setTab(k)}>{t}</button>)}
      </div>
      {tab === "prod" && <Products toast={setToast} />}
      {tab === "ped" && <Orders toast={setToast} />}
      {tab === "dif" && <Share site={site} toast={setToast} />}
      {tab === "conf" && <Settings toast={setToast} />}
    </div>{toast && <div className="toast" role="status" style={{ display: "block" }}>{toast}</div>}</main>
  );
}

function Login() {
  const [email, setEmail] = useState(""), [pw, setPw] = useState(""), [err, setErr] = useState("");
  async function go(e) {
    e.preventDefault(); setErr("");
    const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
    if (error) setErr("Correo o contraseña incorrectos.");
  }
  return (
    <main className="center"><form className="box" style={{ width: "min(400px,100%)", textAlign: "left" }} onSubmit={go}>
      <h1 style={{ fontSize: 32 }}>Panel Ke Gatos</h1>
      <label htmlFor="em">Correo</label><input id="em" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
      <label htmlFor="pw">Contraseña</label><input id="pw" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
      {err && <p className="err">{err}</p>}
      <button type="submit" style={{ width: "100%", marginTop: 14 }}>Entrar</button>
    </form></main>
  );
}

function useProducts() {
  const [list, setList] = useState([]);
  const load = async () => { const { data } = await supabase.from("products").select("*").order("sort").order("created_at"); setList(data || []); };
  useEffect(() => { load(); }, []);
  return [list, load];
}

function Products({ toast }) {
  const [list, load] = useProducts();
  const [p, setP] = useState(EMPTY);
  const [file, setFile] = useState(null);
  const [sure, setSure] = useState(null);
  const set = (k) => (e) => setP({ ...p, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  async function save() {
    const price = +p.price, offer = p.offer_price === "" || p.offer_price == null ? null : +p.offer_price;
    if (!p.name.trim() || !price) return toast("Falta nombre o precio");
    if (offer !== null && offer >= price) return toast("La oferta debe ser menor al precio");
    let image_url = p.image_url;
    if (file) {
      const path = `${Date.now()}-${file.name.replace(/[^\w.]+/g, "_")}`;
      const { error } = await supabase.storage.from("productos").upload(path, file, { contentType: file.type });
      if (error) return toast("No se pudo subir la foto");
      image_url = supabase.storage.from("productos").getPublicUrl(path).data.publicUrl;
    }
    const row = { name: p.name.trim(), category: p.category.trim() || "Otros", price, offer_price: offer, stock: +p.stock || 0, active: !!p.active, description: p.description.trim(), image_url, sort: +p.sort || 0 };
    const { error } = p.id ? await supabase.from("products").update(row).eq("id", p.id) : await supabase.from("products").insert(row);
    if (error) return toast("No se pudo guardar: " + error.message);
    toast("Producto guardado"); setP(EMPTY); setFile(null); load();
  }
  async function del(id) {
    if (sure !== id) { setSure(id); setTimeout(() => setSure(null), 3000); return; }
    const { error } = await supabase.from("products").delete().eq("id", id);
    toast(error ? "No se pudo borrar" : "Producto borrado"); load();
  }
  const cats = [...new Set(list.map((x) => x.category).filter(Boolean))];

  return (<>
    <div className="box">
      <h2 style={{ fontSize: 26 }}>{p.id ? `Editar: ${p.name}` : "Nuevo producto"}</h2>
      <div className="two">
        <div><label htmlFor="pn">Nombre</label><input id="pn" maxLength={80} value={p.name} onChange={set("name")} /></div>
        <div><label htmlFor="pc">Categoría</label><input id="pc" list="cats" maxLength={30} value={p.category} onChange={set("category")} /><datalist id="cats">{cats.map((c) => <option key={c} value={c} />)}</datalist></div>
        <div><label htmlFor="pp">Precio normal (CLP)</label><input id="pp" type="number" min="0" value={p.price} onChange={set("price")} /></div>
        <div><label htmlFor="po">Precio oferta (vacío = sin oferta)</label><input id="po" type="number" min="0" value={p.offer_price ?? ""} onChange={set("offer_price")} /></div>
        <div><label htmlFor="ps">Stock</label><input id="ps" type="number" min="0" value={p.stock} onChange={set("stock")} /></div>
        <div><label htmlFor="po2">Orden (menor aparece primero)</label><input id="po2" type="number" value={p.sort} onChange={set("sort")} /></div>
      </div>
      <label htmlFor="pd">Descripción</label><textarea id="pd" maxLength={400} style={{ minHeight: 70 }} value={p.description} onChange={set("description")} />
      <label htmlFor="pi">Foto</label><input id="pi" type="file" accept="image/*" onChange={(e) => setFile(e.target.files[0] || null)} />
      <label style={{ display: "flex", gap: 10, alignItems: "center" }}><input type="checkbox" style={{ width: 22, minHeight: 22 }} checked={!!p.active} onChange={set("active")} />Visible en la tienda</label>
      <div className="row" style={{ marginTop: 14, maxWidth: 520 }}><button onClick={save}>Guardar producto</button><button className="ghost" onClick={() => { setP(EMPTY); setFile(null); }}>Limpiar</button></div>
    </div>
    <div className="box"><table className="stack"><thead><tr><th>Foto</th><th>Producto</th><th>Precio</th><th>Oferta</th><th>Stock</th><th>Acciones</th></tr></thead><tbody>
      {list.map((x) => (
        <tr key={x.id}>
          <td><span className="mini"><Pic p={x} /></span></td>
          <td><b>{x.name}</b><br /><span className="note">{x.category}{x.active ? "" : " · oculto"}</span></td>
          <td>{clp(x.price)}</td><td>{x.offer_price ? clp(x.offer_price) : "—"}</td><td>{x.stock}</td>
          <td><div className="row">
            <button className="sm" onClick={() => { setP({ ...x, offer_price: x.offer_price ?? "" }); setFile(null); scrollTo({ top: 0, behavior: "smooth" }); }}>Editar</button>
            <button className="sm ghost" onClick={() => del(x.id)}>{sure === x.id ? "¿Seguro?" : "Borrar"}</button>
          </div></td>
        </tr>
      ))}
    </tbody></table></div>
  </>);
}

function Orders({ toast }) {
  const [list, setList] = useState([]);
  const load = async () => { const { data } = await supabase.from("orders").select("*").order("created_at", { ascending: false }).limit(200); setList(data || []); };
  useEffect(() => { load(); }, []);
  async function setStatus(o, status) {
    const { error } = await supabase.from("orders").update({ status }).eq("id", o.id);
    toast(error ? "No se pudo cambiar" : "Estado actualizado"); load();
  }
  if (!list.length) return <div className="box"><p>Aún no hay pedidos pagados online. Los pedidos por WhatsApp llegan directo a tu teléfono.</p></div>;
  return (
    <div className="box"><table className="stack"><thead><tr><th>Fecha</th><th>Cliente</th><th>Productos</th><th>Total</th><th>Estado</th></tr></thead><tbody>
      {list.map((o) => {
        const tel = String(o.customer?.phone || "").replace(/\D/g, "");
        return (
          <tr key={o.id}>
            <td>{new Date(o.created_at).toLocaleString("es-CL", { dateStyle: "short", timeStyle: "short" })}</td>
            <td><b>{o.customer?.name}</b><br /><span className="note">{o.customer?.email}<br />{o.customer?.delivery}{o.customer?.address ? `: ${o.customer.address}` : ""}</span>
              {tel && <><br /><a href={`https://wa.me/${tel.length === 9 ? "56" + tel : tel}`} target="_blank" rel="noopener">Escribir por WhatsApp</a></>}</td>
            <td>{(o.items || []).map((i) => `${i.qty} x ${i.name}`).join(", ")}</td>
            <td>{clp(o.total)}</td>
            <td><span className={`st ${o.status}`}>{o.status}</span>
              <select aria-label="Cambiar estado" value={o.status} onChange={(e) => setStatus(o, e.target.value)} style={{ marginTop: 6 }}>{STATUS.map((s) => <option key={s}>{s}</option>)}</select></td>
          </tr>
        );
      })}
    </tbody></table></div>
  );
}

function Share({ site, toast }) {
  const [list] = useProducts();
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [sel, setSel] = useState(null);
  const [text, setText] = useState("");
  useEffect(() => { supabase.from("settings").select("data").eq("id", 1).maybeSingle().then(({ data }) => setSettings({ ...DEFAULT_SETTINGS, ...(data?.data || {}) })); }, []);
  const offers = list.filter((p) => p.active && finalPrice(p) < p.price);
  const chosen = sel || new Set(offers.map((p) => p.id));
  useEffect(() => { const l = offers.filter((p) => chosen.has(p.id)); setText(l.length ? shareMessage(settings, l, site) : ""); }, [list, sel, settings]); // eslint-disable-line
  const toggle = (id) => { const n = new Set(chosen); n.has(id) ? n.delete(id) : n.add(id); setSel(n); };
  async function copy() { try { await navigator.clipboard.writeText(text); toast("Texto copiado"); } catch { toast("Selecciona y copia el texto"); } }
  return (
    <div className="box">
      <h2 style={{ fontSize: 26 }}>Texto listo para WhatsApp e Instagram</h2>
      <p className="note">Elige ofertas, copia el texto o ábrelo en WhatsApp para enviarlo a tus contactos, grupos o estados. En Instagram pégalo en tu publicación o historia, y deja el enlace de la tienda en tu bio.</p>
      {offers.length ? offers.map((p) => (
        <label key={p.id} style={{ fontWeight: 600, display: "flex", gap: 10, alignItems: "center" }}>
          <input type="checkbox" style={{ width: 22, minHeight: 22 }} checked={chosen.has(p.id)} onChange={() => toggle(p.id)} />
          {p.name}: {clp(finalPrice(p))} (antes {clp(p.price)})
        </label>)) : <p>No hay productos con precio oferta. Ponle precio oferta a un producto en la pestaña Productos.</p>}
      <label htmlFor="dt">Mensaje</label><textarea id="dt" style={{ minHeight: 180 }} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="row" style={{ marginTop: 12, maxWidth: 620 }}>
        <button onClick={copy}>Copiar texto</button>
        <a className="btn wa" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener">Abrir en WhatsApp</a>
        <a className="btn alt" href={`https://instagram.com/${encodeURIComponent(settings.instagram || "")}`} target="_blank" rel="noopener">Abrir Instagram</a>
      </div>
    </div>
  );
}

function Settings({ toast }) {
  const [s, setS] = useState(null);
  useEffect(() => { supabase.from("settings").select("data").eq("id", 1).maybeSingle().then(({ data }) => setS({ ...DEFAULT_SETTINGS, ...(data?.data || {}) })); }, []);
  if (!s) return <div className="box"><p>Cargando…</p></div>;
  async function save() {
    const d = { ...s, whatsapp: String(s.whatsapp).replace(/\D/g, ""), instagram: String(s.instagram).replace(/^@/, "").trim(), shippingCost: Math.max(0, +s.shippingCost || 0) };
    const { error } = await supabase.from("settings").update({ data: d, updated_at: new Date().toISOString() }).eq("id", 1);
    toast(error ? "No se pudo guardar" : "Configuración guardada");
  }
  return (
    <div className="box">
      <div className="two">
        {FIELDS.map(([k, label, type]) => (
          <div key={k} style={type === "area" ? { gridColumn: "1/-1" } : null}>
            <label htmlFor={"c-" + k}>{label}</label>
            {type === "area"
              ? <textarea id={"c-" + k} maxLength={300} style={{ minHeight: 70 }} value={s[k] ?? ""} onChange={(e) => setS({ ...s, [k]: e.target.value })} />
              : <input id={"c-" + k} type={type || "text"} value={s[k] ?? ""} onChange={(e) => setS({ ...s, [k]: e.target.value })} />}
          </div>
        ))}
      </div>
      <div className="row" style={{ marginTop: 14, maxWidth: 420 }}><button onClick={save}>Guardar configuración</button></div>
    </div>
  );
}
