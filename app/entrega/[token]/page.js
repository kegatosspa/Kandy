import { supabaseAdmin } from "@/lib/supabase";
import { isUuid } from "@/lib/order";
import { clp, linkLimit } from "@/lib/config";
import { waPhone } from "@/lib/api";
import Confirm from "./Confirm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Confirmar entrega", robots: { index: false, follow: false }, referrer: "no-referrer" };

// Lo abre el repartidor. Muestra solo lo necesario para entregar, y nada después de la entrega.
export default async function Entrega({ params }) {
  const { token } = await params;
  const { data: o } = isUuid(token) ? await supabaseAdmin().from("orders").select("id,customer,items,total,paid_at,ship_address")
    .eq("delivery_token", token).is("delivered_at", null).gte("shipped_at", linkLimit()).maybeSingle() : {};
  if (!o) return <main className="center"><div><h1 style={{ fontSize: 32 }}>Este enlace ya no sirve</h1><p>La entrega ya se confirmó o el pedido cambió. Si tienes dudas, escríbele a la tienda.</p></div></main>;
  const c = o.customer, tel = waPhone(c.phone);
  return (
    <main className="center"><div className="box ticket">
      <h1 style={{ fontSize: 30 }}>Entrega {o.id.slice(0, 8).toUpperCase()}</h1>
      <p><b>{c.name}</b><br /><a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(o.ship_address || "")}`} target="_blank" rel="noopener noreferrer">{o.ship_address}</a>{tel && <><br /><a href={`tel:+${tel}`}>Llamar al +{tel}</a></>}</p>
      <p>{o.items.map((i) => `${i.qty} x ${i.name}`).join(", ")}{c.note && <><br />Comentario: {c.note}</>}</p>
      {!o.paid_at && <p className="warn">Falta pagar {clp(o.total)}. Confírmalo con la tienda antes de entregar.</p>}
      <Confirm token={token} name={c.name} />
    </div></main>
  );
}
