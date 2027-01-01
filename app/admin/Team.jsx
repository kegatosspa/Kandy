"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { staffPost } from "@/lib/api";

const BLANK = { name: "", email: "", phone: "", password: "" };

export default function Team({ toast, me }) {
  const [list, setList] = useState([]);
  const [log, setLog] = useState([]);
  const [f, setF] = useState(BLANK);
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState({});
  async function load() {
    const [s, a] = await Promise.all([
      supabase.from("staff").select("*").order("created_at"),
      supabase.from("activity").select("*").order("id", { ascending: false }).limit(100),
    ]);
    if (s.error || a.error) toast("No se pudo cargar");
    setList(s.data || []); setLog(a.data || []);
  }
  useEffect(() => { load(); }, []); // eslint-disable-line
  async function add(e) {
    e.preventDefault(); setBusy(true);
    const r = await staffPost("/api/usuarios", f);
    setBusy(false);
    toast(r.ok ? "Administrador agregado" : r.error || "No se pudo crear la cuenta");
    if (r.ok) { setF(BLANK); load(); }
  }
  async function change(s, row, msg) {
    const { error } = await supabase.from("staff").update(row).eq("user_id", s.user_id);
    toast(error ? "No se pudo guardar" : msg); load();
  }
  async function myPw(e) {
    e.preventDefault();
    if (pw.length < 10) return toast("Usa al menos 10 caracteres");
    const { error } = await supabase.auth.updateUser({ password: pw });
    toast(error ? "No se pudo cambiar: " + error.message : "Contraseña cambiada"); if (!error) setPw("");
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (<>
    <div className="box">
      <h2 style={{ fontSize: 26 }}>Administradores</h2>
      <p className="note">Cada persona entra con su propio correo y contraseña. Todos tienen acceso completo al panel, incluidos los costos y los clientes. Quienes tengan los avisos marcados reciben un correo por cada compra, despacho y entrega.</p>
      <table className="stack"><thead><tr><th>Nombre</th><th>Correo</th><th>Celular</th><th>Avisos</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>
        {list.map((s) => { const e1 = { name: s.name, phone: s.phone || "", ...edit[s.user_id] }, n = e1.name; const ed = (k) => (e) => setEdit({ ...edit, [s.user_id]: { ...e1, [k]: e.target.value } }); return (
          <tr key={s.user_id}><td><input aria-label={`Nombre de ${s.email}`} maxLength={60} value={n} onChange={ed("name")} /></td>
            <td>{s.email}{s.user_id === me.user_id && " (tú)"}</td><td><input aria-label={`Celular de ${s.email}`} type="tel" value={e1.phone} onChange={ed("phone")} /></td>
            <td><input aria-label={`Avisos para ${s.email}`} type="checkbox" style={{ width: 22, minHeight: 22 }} checked={s.notify} onChange={(e) => change(s, { notify: e.target.checked }, "Avisos actualizados")} /></td><td>{s.active ? "Activo" : "Desactivado"}</td>
            <td><div className="row">{n.trim() && (n !== s.name || e1.phone !== (s.phone || "")) && <button type="button" className="sm" onClick={() => change(s, { name: n.trim(), phone: e1.phone.replace(/\D/g, "") || null }, "Datos guardados")}>Guardar</button>}
              {s.user_id !== me.user_id && <button type="button" className="sm ghost" onClick={() => change(s, { active: !s.active }, s.active ? "Ya no puede entrar" : "Puede volver a entrar")}>{s.active ? "Desactivar" : "Activar"}</button>}</div></td></tr>); })}
      </tbody></table>
    </div>
    <form className="box" onSubmit={add}>
      <h2 style={{ fontSize: 26 }}>Agregar administrador</h2>
      <div className="two">
        <div><label htmlFor="tn">Nombre</label><input id="tn" required maxLength={60} value={f.name} onChange={set("name")} /></div>
        <div><label htmlFor="te">Correo</label><input id="te" type="email" required value={f.email} onChange={set("email")} /></div>
        <div><label htmlFor="tc">Celular</label><input id="tc" type="tel" value={f.phone} onChange={set("phone")} /></div>
        <div><label htmlFor="tp">Contraseña inicial (mínimo 10 caracteres)</label><input id="tp" type="password" required minLength={10} autoComplete="new-password" value={f.password} onChange={set("password")} /></div>
      </div>
      <p className="note">Entrégale la contraseña en persona y pídele que la cambie aquí mismo al entrar.</p>
      <button type="submit" disabled={busy}>Agregar</button>
    </form>
    <form className="box" onSubmit={myPw}>
      <h2 style={{ fontSize: 26 }}>Cambiar mi contraseña</h2>
      <div style={{ maxWidth: 360 }}><label htmlFor="mp">Contraseña nueva</label><input id="mp" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></div>
      <button type="submit" style={{ marginTop: 12 }}>Cambiar</button>
    </form>
    <div className="box">
      <h2 style={{ fontSize: 26 }}>Historial</h2>
      <p className="note">Los últimos 100 movimientos.</p>
      <table className="stack"><thead><tr><th>Fecha</th><th>Quién</th><th>Qué hizo</th><th>Detalle</th></tr></thead><tbody>
        {log.map((a) => <tr key={a.id}><td>{new Date(a.at).toLocaleString("es-CL", { dateStyle: "short", timeStyle: "short" })}</td><td>{a.who}</td><td>{a.action}</td><td>{a.detail}</td></tr>)}
      </tbody></table>
    </div>
  </>);
}
