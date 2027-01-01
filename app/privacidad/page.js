import { getStore } from "@/lib/data";
export const metadata = { title: "Política de privacidad" };
export default async function Privacidad() {
  const { settings: s } = await getStore();
  return (
    <main className="wrap" style={{ maxWidth: 760, paddingBlock: 32 }}>
      <h1 style={{ fontSize: 38 }}>Política de privacidad</h1>
      <p><b>Quién es responsable:</b> {s.name}. Para cualquier consulta sobre tus datos escribe a <a href={`mailto:${s.email}`}>{s.email}</a>.</p>
      <h2>Qué datos guardamos</h2>
      <p>Nombre, correo, teléfono, dirección de despacho y el detalle de tus compras. No vemos ni guardamos los datos de tu tarjeta: los maneja Mercado Pago.</p>
      <h2>Para qué los usamos</h2>
      <p>Para preparar y entregar tu pedido, enviarte tu ticket o boleta y cumplir con las obligaciones tributarias. Solo si marcas la casilla, también para enviarte ofertas y productos nuevos por correo o WhatsApp.</p>
      <h2>Con quién los compartimos</h2>
      <p>Solo con los servicios que hacen funcionar la tienda: Mercado Pago (pagos), Supabase (base de datos, con servidores en Brasil), Vercel (sitio web), nuestro proveedor de correo y el servicio de despacho. También con el Servicio de Impuestos Internos cuando la ley lo exige. No vendemos tus datos.</p>
      <h2>Cuánto tiempo</h2>
      <p>Los datos de las ventas, durante el plazo que exige la ley tributaria. Tus datos para promociones, hasta que te des de baja.</p>
      <h2>Tus derechos</h2>
      <p>Puedes pedir acceso, corrección, eliminación, bloqueo o una copia de tus datos, y oponerte a su uso, escribiendo a <a href={`mailto:${s.email}`}>{s.email}</a>. Para dejar de recibir promociones basta con pedirlo por ese correo, por WhatsApp o con el enlace que va en cada mensaje. Si no quedas conforme, puedes reclamar ante la Agencia de Protección de Datos Personales.</p>
      <p><a href="/">Volver a la tienda</a></p>
    </main>
  );
}
