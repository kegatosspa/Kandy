import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase";
import { getStore } from "@/lib/data";
import { isUuid } from "@/lib/order";
import { clp } from "@/lib/config";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tu ticket", robots: { index: false, follow: false } };

// El id del pedido es imposible de adivinar. No se muestran correo, teléfono ni dirección.
export default async function Ticket({ params }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const db = supabaseAdmin();
  const [{ data: o }, { data: v }, { settings: s }] = await Promise.all([
    db.from("orders").select("id,created_at,items,total,status,shipped_at,courier,tracking,delivered_at").eq("id", id).maybeSingle(),
    db.from("sales").select("sold_at,net,iva,total,status,doc_type,folio,doc_path").eq("order_id", id).maybeSingle(),
    getStore(),
  ]);
  if (!o) notFound();
  const paid = v?.status === "vigente";
  let pdf = null;
  if (paid && v.doc_path) pdf = (await db.storage.from("boletas").createSignedUrl(v.doc_path, 600)).data?.signedUrl;
  const ship = o.total - o.items.reduce((t, i) => t + i.qty * i.unit, 0);
  const date = new Date(v?.sold_at || o.created_at).toLocaleString("es-CL", { dateStyle: "long", timeStyle: "short", timeZone: "America/Santiago" });
  return (
    <main className="center"><div className="box ticket">
      <h1 style={{ fontSize: 32 }}>{s.name}</h1>
      <p className="note">Pedido {o.id.slice(0, 8).toUpperCase()}<br />{date}</p>
      {o.items.map((i) => <div className="tl" key={i.id}><span>{i.qty} x {i.name}</span><span>{clp(i.qty * i.unit)}</span></div>)}
      {ship > 0 && <div className="tl"><span>Despacho</span><span>{clp(ship)}</span></div>}
      {paid && <><div className="tl note"><span>Neto</span><span>{clp(v.net)}</span></div><div className="tl note"><span>IVA (19%)</span><span>{clp(v.iva)}</span></div></>}
      <div className="tot" style={{ marginTop: 8 }}><span>Total</span><span>{clp(o.total)}</span></div>
      {!paid ? <p>{v || ["rechazado", "cancelado"].includes(o.status) ? "Esta compra fue anulada." : "Pedido pendiente de pago."}</p>
        : v.folio ? <p><b>Boleta electrónica N° {v.folio}</b></p>
        : v.doc_type === "voucher" ? <p>Pagado con tarjeta. El comprobante de pago electrónico vale como boleta.</p>
        : <p>Pago recibido. Tu boleta electrónica aparecerá en esta misma página.</p>}
      {o.shipped_at && !o.delivered_at && <p>En camino{[o.courier, o.tracking].some(Boolean) && `: ${[o.courier, o.tracking].filter(Boolean).join(" · ")}`}</p>}
      {o.delivered_at && <p>Entregado el {new Date(o.delivered_at).toLocaleDateString("es-CL", { dateStyle: "long", timeZone: "America/Santiago" })}</p>}
      {pdf && <a className="btn" href={pdf}>Ver boleta en PDF</a>}
      {!v?.folio && <p className="note">Este ticket es un resumen de tu compra y no reemplaza la boleta.</p>}
      <p><a href="/">Volver a la tienda</a></p>
    </div></main>
  );
}
