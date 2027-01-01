"use client";
import { useState } from "react";
export default function Baja({ token }) {
  const [st, setSt] = useState("");
  async function go() {
    setSt("busy");
    const r = await fetch("/api/baja", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) }).catch(() => null);
    setSt(r?.ok ? "ok" : "err");
  }
  return (
    <main className="center"><div style={{ maxWidth: 480 }}>
      <h1 style={{ fontSize: 36 }}>{st === "ok" ? "Listo, no te enviaremos más promociones" : "¿Dejar de recibir promociones?"}</h1>
      {st !== "ok" && <><p>Ya no te escribiremos con ofertas ni productos nuevos. Seguirás recibiendo los avisos de tus compras.</p>
        <button type="button" onClick={go} disabled={st === "busy" || !token}>Dejar de recibir</button></>}
      {st === "err" && <p className="err" role="alert">No se pudo guardar. Intenta de nuevo o escríbenos.</p>}
      <p><a href="/">Volver a la tienda</a></p>
    </div></main>
  );
}
