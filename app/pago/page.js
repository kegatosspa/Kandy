import { getStore } from "@/lib/data";
import { waNumber } from "@/lib/config";
import ClearCart from "./ClearCart";

const MSG = {
  ok: ["¡Pago recibido!", "Gracias por tu compra. Te enviamos el comprobante a tu correo y te contactaremos para coordinar la entrega."],
  pendiente: ["Pago en proceso", "Tu pago está pendiente. Te avisaremos cuando se confirme."],
  error: ["El pago no se completó", "No se hizo ningún cobro. Puedes intentarlo de nuevo o enviarnos tu pedido por WhatsApp."],
};

export default async function Pago({ searchParams }) {
  const { estado } = await searchParams;
  const [t, d] = MSG[estado] || MSG.error;
  const { settings } = await getStore();
  return (
    <main className="center">
      {estado === "ok" && <ClearCart />}
      <div style={{ maxWidth: 520 }}>
        <h1 style={{ fontSize: 44 }}>{t}</h1>
        <p>{d}</p>
        <div className="row">
          <a className="btn" href="/">Volver a la tienda</a>
          <a className="btn wa" href={`https://wa.me/${waNumber(settings)}`} target="_blank" rel="noopener">WhatsApp</a>
        </div>
      </div>
    </main>
  );
}
