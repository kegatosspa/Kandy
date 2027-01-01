"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { downloadCsv } from "@/lib/csv";

export default function Customers({ toast, site }) {
  const [list, setList] = useState(null);
  const [only, setOnly] = useState(false);
  const [sure, setSure] = useState(null);
  async function load() {
    const all = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from("customers").select("*").order("last_order_at", { ascending: false, nullsFirst: false }).order("id").range(from, from + 999);
      if (error) { toast("No se pudieron cargar los clientes"); return; }
      all.push(...data);
      if (data.length < 1000) break;
    }
    setList(all);
  }
  useEffect(() => { load(); }, []); // eslint-disable-line
  const yes = (list || []).filter((c) => c.marketing);
  const shown = only ? yes : list || [];
  const day = (d) => (d ? new Date(d).toLocaleDateString("es-CL") : "");

  async function off(c) {
    const { error } = await supabase.from("customers").update({ marketing: false, marketing_off_at: new Date().toISOString() }).eq("id", c.id);
    toast(error ? "No se pudo guardar" : "Ya no recibirá promociones"); load();
  }
  async function del(c) {
    if (sure !== c.id) { setSure(c.id); setTimeout(() => setSure(null), 3000); return; }
    const { error } = await supabase.from("customers").delete().eq("id", c.id);
    toast(error ? "No se pudo borrar" : "Cliente borrado de la lista"); load();
  }
  // Solo quienes aceptaron, con su enlace de baja, que debe ir en cada mensaje
  const csv = () => downloadCsv("clientes-promociones.csv", [["Nombre", "Correo", "WhatsApp", "Aceptó el", "Enlace de baja"],
    ...yes.map((c) => [c.name, c.email, c.phone, day(c.marketing_at), `${site || location.origin}/baja?t=${c.unsub_token}`])]);

  return (
    <div className="box">
      <h2 style={{ fontSize: 26 }}>Clientes</h2>
      <p>{list ? `${list.length} guardados, ${yes.length} aceptaron recibir promociones.` : "Cargando…"}</p>
      <p className="note">Cada cliente se guarda solo al comprar. Envía ofertas y productos nuevos únicamente a quienes aceptaron, e incluye siempre su enlace de baja.</p>
      <div className="row" style={{ maxWidth: 560 }}>
        <button type="button" onClick={csv} disabled={!yes.length}>Descargar lista para promociones</button>
        <button type="button" className="chip" aria-pressed={only} onClick={() => setOnly(!only)}>Ver solo los que aceptaron</button>
      </div>
      {shown.length > 0 && <table className="stack" style={{ marginTop: 14 }}><thead><tr><th>Cliente</th><th>Contacto</th><th>Última compra</th><th>Promociones</th><th>Acciones</th></tr></thead><tbody>
        {shown.map((c) => (
          <tr key={c.id}>
            <td><b>{c.name}</b></td><td>{c.email}{c.email && c.phone && <br />}{c.phone && `+${c.phone}`}</td><td>{day(c.last_order_at)}</td>
            <td>{c.marketing ? `Aceptó el ${day(c.marketing_at)}` : c.marketing_off_at ? `Se dio de baja el ${day(c.marketing_off_at)}` : "No aceptó"}</td>
            <td><div className="row">{c.marketing && <button type="button" className="sm ghost" onClick={() => off(c)}>Dar de baja</button>}
              <button type="button" className="sm ghost" onClick={() => del(c)}>{sure === c.id ? "¿Seguro?" : "Borrar"}</button></div></td>
          </tr>
        ))}
      </tbody></table>}
    </div>
  );
}
