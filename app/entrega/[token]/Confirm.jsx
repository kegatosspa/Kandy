"use client";
import { useState } from "react";
export default function Confirm({ token, name }) {
  const [who, setWho] = useState(name || "");
  const [st, setSt] = useState("");
  const [err, setErr] = useState("");
  async function go(e) {
    e.preventDefault(); setSt("busy"); setErr("");
    const r = await fetch("/api/entrega", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, received_by: who }) }).catch(() => null);
    if (r?.ok) return setSt("ok");
    setErr((await r?.json().catch(() => null))?.error || "No se pudo guardar. Revisa tu conexión e intenta de nuevo."); setSt("");
  }
  if (st === "ok") return <p role="status"><b>Entrega confirmada. ¡Gracias!</b></p>;
  return (
    <form onSubmit={go}>
      <label htmlFor="who">Quién recibió</label><input id="who" maxLength={80} value={who} onChange={(e) => setWho(e.target.value)} />
      {err && <p className="err" role="alert">{err}</p>}
      <button type="submit" disabled={st === "busy"} style={{ width: "100%", marginTop: 14 }}>{st === "busy" ? "Guardando…" : "Confirmar entrega"}</button>
    </form>
  );
}
