-- Ejecutar una vez en Supabase > SQL Editor
create table if not exists settings (
  id int primary key default 1 check (id = 1),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz default now()
);
insert into settings (id, data) values (1, '{}') on conflict do nothing;

create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text default 'Otros',
  description text default '',
  price int not null check (price > 0),
  offer_price int check (offer_price is null or offer_price > 0),
  stock int not null default 0,
  active boolean not null default true,
  image_url text,
  sort int not null default 0,
  created_at timestamptz default now()
);

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  customer jsonb not null,
  items jsonb not null,
  total int not null,
  status text not null default 'pendiente', -- pendiente | pagado | rechazado | enviado | cancelado
  mp_payment_id text
);

alter table settings enable row level security;
alter table products enable row level security;
alter table orders enable row level security;

-- Cualquiera puede leer la tienda; solo usuarios con sesión (el administrador) pueden editar.
-- IMPORTANTE: en Authentication > Providers > Email, desactiva "Allow new users to sign up".
create policy "leer settings" on settings for select using (true);
create policy "editar settings" on settings for update to authenticated using (true) with check (true);
create policy "leer productos" on products for select using (active or auth.role() = 'authenticated');
create policy "editar productos" on products for all to authenticated using (true) with check (true);
create policy "admin ve pedidos" on orders for select to authenticated using (true);
create policy "admin edita pedidos" on orders for update to authenticated using (true) with check (true);
-- Los pedidos los crea el servidor con la service role key (no necesita política de insert).

-- Fotos de productos
insert into storage.buckets (id, name, public) values ('productos', 'productos', true) on conflict do nothing;
create policy "subir fotos" on storage.objects for insert to authenticated with check (bucket_id = 'productos');
create policy "borrar fotos" on storage.objects for delete to authenticated using (bucket_id = 'productos');

-- Descuenta stock de forma segura cuando un pago se aprueba
create or replace function descontar_stock(p_items jsonb) returns void
language sql security definer set search_path = public as $$
  update products p set stock = greatest(0, p.stock - (i->>'qty')::int)
  from jsonb_array_elements(p_items) i where p.id = (i->>'id')::uuid;
$$;
revoke execute on function descontar_stock(jsonb) from public, anon, authenticated;

-- Productos de ejemplo (bórralos desde el panel cuando cargues los tuyos)
insert into products (name, category, description, price, offer_price, stock, sort) values
 ('Alimento gato adulto 3 kg','Alimento','Croquetas con pollo y arroz para gatos adultos.',18990,15990,20,1),
 ('Arena aglomerante 10 kg','Arena','Control de olor, se aglomera rápido y es fácil de limpiar.',12990,null,30,2),
 ('Rascador torre 90 cm','Rascadores','Tres niveles, cueva y poste de sisal.',34990,29990,6,3),
 ('Varita con plumas','Juguetes','Juguete interactivo para sesiones de caza.',4990,null,40,4),
 ('Cama redonda suave','Camas','Bordes altos y relleno lavable.',19990,16990,10,5),
 ('Snacks de salmón 80 g','Alimento','Premios crujientes para entrenar y consentir.',3490,null,50,6);
