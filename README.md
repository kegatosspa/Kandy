# Tienda Ke Gatos

Tienda online con catálogo, carrito, cobro con Mercado Pago, pedidos por WhatsApp, ofertas para compartir en WhatsApp e Instagram, y un panel de administración en `/admin`.

Hecha con Next.js (sitio), Supabase (base de datos, fotos y acceso al panel) y Mercado Pago Checkout Pro (cobros). Se publica en Vercel.

## Puesta en marcha (una sola vez)

### 1. Supabase (base de datos)
1. Crea una cuenta y un proyecto en supabase.com (región São Paulo, la más cercana a Chile).
2. Abre **SQL Editor**, pega todo el archivo `supabase/schema.sql` y ejecútalo. Crea las tablas, permisos, el lugar para fotos y 6 productos de ejemplo.
3. En **Authentication > Users > Add user**, crea tu usuario administrador (tu correo y una contraseña segura).
4. En **Authentication > Sign In / Providers > Email**, desactiva **Allow new users to sign up**. Así nadie más puede crearse una cuenta para entrar al panel.
5. En **Project Settings > API** copia: Project URL, `anon` key y `service_role` key (esta última es secreta).

6. En **SQL Editor** ejecuta también `supabase/ventas.sql`, después de crear tu usuario. Agrega administradores, costos, clientes, ventas y entregas. Luego ejecuta `supabase/boletas.sql`.

### 2. Mercado Pago (cobros)
1. Entra a mercadopago.cl/developers con tu cuenta de vendedor, ve a **Tus integraciones** y crea una aplicación (tipo "Pagos online", producto "Checkout Pro").
2. Copia el **Access Token de producción** (es secreto, no lo compartas por chat).
3. Para probar antes de cobrar de verdad, usa primero el Access Token de **prueba** y las tarjetas de prueba de Mercado Pago.

### 3. Vercel (publicar el sitio)
1. Crea una cuenta en vercel.com con tu GitHub e importa este repositorio.
2. En **Settings > Environment Variables** agrega las variables de `.env.example`:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - `MP_ACCESS_TOKEN`
   - `NEXT_PUBLIC_SITE_URL` (la dirección final, ej. `https://kegatos.cl`)
3. Haz **Deploy**.

### 4. Dominio propio
La tienda está en **https://www.kegatos.cl**. El DNS del dominio está en iHost:
- `www` es un CNAME a Vercel (`ee04c498f6933dd3.vercel-dns-017.com`).
- `kegatos.cl` sin www **sigue apuntando a iHost**, porque ahí funciona el correo @kegatos.cl. No cambies ese registro A ni el MX. Para llevar kegatos.cl a la tienda, usa una redirección en iHost hacia `https://www.kegatos.cl`.

### 5. Primer uso
1. Entra a `tu-sitio/admin` con el usuario del paso 1.3.
2. En **Textos, colores y contacto** pon tu WhatsApp real (ej. 56912345678), tu Instagram, textos y colores.
3. En **Productos** borra los de ejemplo y carga los tuyos con foto, precio, oferta y stock.
4. Haz una compra de prueba con el token de prueba de Mercado Pago y revisa que aparezca como **pagado** en **Pedidos**.

## Cómo funciona el cobro
- El cliente arma el carrito y pulsa **Pagar con Mercado Pago**. El servidor recalcula los precios desde la base de datos (el navegador no puede cambiarlos), guarda el pedido como `pendiente` y abre el pago de Mercado Pago.
- Mercado Pago avisa a `/api/mp-webhook`. El sitio consulta el pago directamente a Mercado Pago, marca el pedido como `pagado`, registra la venta y descuenta el stock.
- También existe el botón **Enviar pedido por WhatsApp**, que abre WhatsApp con el detalle del pedido para coordinar y cobrar por transferencia.

## Ventas, boletas y entregas
- **Pedidos:** los de la web y los de WhatsApp quedan guardados. Cada uno tiene tres pasos: pago, envío y entrega, con la fecha y quién lo confirmó. Al confirmar el pago se registra la venta y se descuenta el stock. Si se cancela, la venta se anula y el stock vuelve.
- **Repartidor:** al registrar el envío, el panel arma un enlace para enviarle por WhatsApp. Con él confirma la entrega sin entrar al panel. Sirve una sola vez y vence a los 30 días.
- **Costo:** se escribe sin IVA y solo lo ven los administradores. La ganancia es la venta sin IVA menos el costo.
- **Boletas:** con las variables `SF_*` en Vercel y `SF_AMBIENTE=produccion`, la boleta se emite sola con SimpleFactura al confirmar un pago que no sea con tarjeta. Sin eso, en **Ventas y boletas** se anota el número y se sube el PDF. El cliente la ve en su ticket. Si una emisión queda "por revisar", búscala en SimpleFactura antes de reintentar, para no emitirla dos veces. Las ventas con tarjeta figuran como "comprobante de tarjeta"; revisa en el SII qué modelo de emisión tienes declarado.
- **Clientes:** se guardan solos al comprar. La lista para promociones incluye solo a quienes marcaron la casilla, con su enlace de baja.
- **Administradores:** cada uno entra con su cuenta, creada en la pestaña **Administradores**. Una cuenta creada directo en Supabase no tiene acceso al panel.
- **Correos:** con las variables `SMTP_*` en Vercel se envían solos el ticket (pagos con Mercado Pago), el aviso de entrega al cliente y los avisos de compra, despacho y entrega a los administradores. Los mensajes de WhatsApp los abre el panel ya escritos y los envía una persona.

## Desarrollo local
```
cp .env.example .env.local   # y completa los valores
npm install
npm run dev
```
