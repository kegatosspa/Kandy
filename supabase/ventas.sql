-- Administradores, costos, clientes, ventas, boletas y entregas. Ejecutar una vez, después de schema.sql.

-- Administradores: cada uno entra con su propia sesión y todos tienen acceso completo.
-- Una cuenta que no está aquí, o está inactiva, no puede ver ni cambiar nada del panel.
create table if not exists staff (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text not null,
  phone text,                            -- celular para avisos
  notify boolean not null default true,  -- recibe avisos de compras, despachos y entregas
  active boolean not null default true,
  invited_by uuid,
  created_at timestamptz not null default now()
);
insert into staff (user_id, name, email) select id, split_part(email, '@', 1), email from auth.users where email is not null
on conflict do nothing;

create or replace function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff where user_id = auth.uid() and active);
$$;
alter table staff enable row level security;
revoke all on staff from anon;
revoke insert, update, delete on staff from authenticated;
grant update (name, phone, notify, active) on staff to authenticated;
create policy "ver administradores" on staff for select to authenticated using (is_staff());
-- Nadie puede desactivarse a sí mismo, para que la tienda nunca quede sin administrador.
create policy "editar administradores" on staff for update to authenticated using (is_staff()) with check (is_staff() and (active or user_id <> auth.uid()));

-- Los permisos de schema.sql eran para cualquier cuenta con sesión; ahora, solo administradores.
drop policy "editar settings" on settings;
drop policy "leer productos" on products;
drop policy "editar productos" on products;
drop policy "admin ve pedidos" on orders;
drop policy "admin edita pedidos" on orders;
drop policy "subir fotos" on storage.objects;
drop policy "borrar fotos" on storage.objects;
create policy "editar settings" on settings for update to authenticated using (is_staff()) with check (is_staff());
create policy "leer productos" on products for select using (active or is_staff());
create policy "editar productos" on products for all to authenticated using (is_staff()) with check (is_staff());
create policy "admin ve pedidos" on orders for select to authenticated using (is_staff());
create policy "admin edita pedidos" on orders for update to authenticated using (is_staff()) with check (is_staff());
create policy "subir fotos" on storage.objects for insert to authenticated with check (bucket_id = 'productos' and is_staff());
create policy "borrar fotos" on storage.objects for delete to authenticated using (bucket_id = 'productos' and is_staff());

-- Historial: quién hizo cada cosa. Solo lo escribe la base de datos.
create table if not exists activity (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid,
  who text not null,
  action text not null,
  detail text
);
create index if not exists activity_at on activity (at desc);
alter table activity enable row level security;
revoke all on activity from anon;
revoke insert, update, delete on activity from authenticated;
create policy "ver historial" on activity for select to authenticated using (is_staff());

-- Precio de costo: en tabla aparte porque "products" la lee cualquier visitante de la tienda.
create table if not exists product_costs (
  product_id uuid primary key references products(id) on delete cascade,
  cost int not null check (cost >= 0), -- neto, sin IVA
  updated_at timestamptz not null default now()
);

create table if not exists customers (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null,
  email text unique,
  phone text, -- solo dígitos, con código de país
  marketing boolean not null default false, -- aceptó recibir promociones
  marketing_at timestamptz,      -- cuándo aceptó
  marketing_source text,         -- dónde aceptó
  marketing_off_at timestamptz,  -- cuándo se dio de baja
  unsub_token uuid not null unique default gen_random_uuid(),
  last_order_at timestamptz
);
create index if not exists customers_phone on customers (phone);

alter table orders
  add column if not exists channel text not null default 'web',  -- web | whatsapp | tienda
  add column if not exists payment_method text,                  -- tarjeta | mercadopago | transferencia | efectivo
  add column if not exists customer_id uuid references customers(id) on delete set null,
  add column if not exists paid_at timestamptz,
  add column if not exists paid_by text,
  add column if not exists shipped_at timestamptz,
  add column if not exists shipped_by text,
  add column if not exists ship_address text,   -- dirección a la que se envió
  add column if not exists courier text,        -- empresa o persona que lo lleva
  add column if not exists courier_phone text,
  add column if not exists tracking text,
  add column if not exists delivery_token uuid unique, -- enlace con que el repartidor confirma la entrega
  add column if not exists delivered_at timestamptz,
  add column if not exists delivered_by text,
  add column if not exists received_by text,    -- quién recibió
  add column if not exists delivery_notice_at timestamptz; -- cuándo se avisó la entrega al cliente
create index if not exists orders_customer on orders (customer_id);

create table if not exists sales (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references orders(id),
  sold_at timestamptz not null default now(),
  channel text not null,
  payment_method text not null,
  items jsonb not null,   -- cada producto con precio y costo al momento de la venta
  total int not null,     -- con IVA
  net int not null,
  iva int not null,
  cost int,               -- neto; null si algún producto no tenía costo cargado
  status text not null default 'vigente' check (status in ('vigente','anulada')),
  doc_type text not null check (doc_type in ('boleta','voucher')),
  folio text,
  doc_path text,          -- PDF en el espacio privado "boletas"
  sent_at timestamptz
);
create index if not exists sales_sold_at on sales (sold_at);

alter table product_costs enable row level security;
alter table customers enable row level security;
alter table sales enable row level security;
revoke all on product_costs, customers, sales from anon;
-- Las ventas las crea la base de datos; desde el panel solo se completan los datos de la boleta.
revoke insert, update, delete on sales from authenticated;
grant update (doc_type, folio, doc_path, sent_at) on sales to authenticated;
create policy "admin costos" on product_costs for all to authenticated using (is_staff()) with check (is_staff());
create policy "admin clientes" on customers for all to authenticated using (is_staff()) with check (is_staff());
create policy "admin ve ventas" on sales for select to authenticated using (is_staff());
create policy "admin completa boleta" on sales for update to authenticated using (is_staff()) with check (is_staff());
create policy "admin crea pedidos" on orders for insert to authenticated with check (is_staff());

create or replace function norm_phone(t text) returns text
language sql immutable set search_path = public as $$
  select case when length(d) = 9 then '56' || d when length(d) between 10 and 15 then d end
  from (select regexp_replace(coalesce(t, ''), '\D', '', 'g') d) x;
$$;

-- Al crear un pedido, guarda o actualiza al cliente.
create or replace function guardar_cliente() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_email text := nullif(lower(trim(new.customer->>'email')), '');
  v_phone text := norm_phone(new.customer->>'phone');
  v_ok boolean := coalesce((new.customer->>'marketing')::boolean, false);
  v_id uuid;
begin
  if v_email is null and v_phone is null then return new; end if;
  perform pg_advisory_xact_lock(hashtext('clientes'));
  select id into v_id from customers where email = v_email;
  if v_id is null and v_phone is not null then
    select id into v_id from customers
    where phone = v_phone and (email is null or v_email is null) order by created_at limit 1;
  end if;
  if v_id is null then
    insert into customers (name, email, phone) values (coalesce(nullif(new.customer->>'name', ''), 'Cliente'), v_email, v_phone)
    returning id into v_id;
  end if;
  -- No marcar la casilla en una compra no borra un permiso dado antes; para eso está la baja.
  update customers set
    email = coalesce(email, v_email), phone = coalesce(v_phone, phone), last_order_at = now(),
    marketing = marketing or v_ok,
    marketing_at = case when v_ok and not marketing then now() else marketing_at end,
    marketing_source = case when v_ok and not marketing then new.channel else marketing_source end,
    marketing_off_at = case when v_ok then null else marketing_off_at end
  where id = v_id;
  new.customer_id := v_id;
  return new;
end $$;
create trigger pedidos_cliente before insert on orders for each row execute function guardar_cliente();

-- Avisos ya enviados a los administradores, para no repetirlos. Solo la usa el servidor.
create table if not exists notices (
  order_id uuid not null references orders(id) on delete cascade,
  kind text not null check (kind in ('compra', 'despacho', 'entrega')),
  primary key (order_id, kind)
);
alter table notices enable row level security;
revoke all on notices from anon, authenticated;

-- Fecha y responsable de cada paso: pago, envío y entrega.
create or replace function quien(p_otro text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select name from staff where user_id = auth.uid()), p_otro);
$$;
create or replace function sellar_pedido() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_quien text := quien('Mercado Pago');
begin
  if new.status in ('rechazado', 'cancelado') then
    new.paid_at := null; new.paid_by := null; new.shipped_at := null; new.shipped_by := null;
    new.delivered_at := null; new.delivered_by := null; new.delivery_notice_at := null; new.delivery_token := null;
    delete from notices where order_id = new.id;
    return new;
  end if;
  if new.status = 'pagado' and new.paid_at is null then new.paid_at := now(); end if;
  if new.status = 'enviado' and new.shipped_at is null then new.shipped_at := now(); end if;
  if new.status = 'entregado' and new.delivered_at is null then new.delivered_at := now(); end if;
  if new.paid_at is not null and new.paid_by is null then new.paid_by := v_quien; end if;
  if new.shipped_at is not null and new.shipped_by is null then new.shipped_by := v_quien; end if;
  if new.shipped_at is not null and new.delivery_token is null then new.delivery_token := gen_random_uuid(); end if;
  if new.delivered_at is not null and new.delivered_by is null then new.delivered_by := v_quien; end if;
  return new;
end $$;
create trigger pedidos_sellos before insert or update on orders for each row execute function sellar_pedido();

-- Al quedar pagado un pedido, registra la venta y descuenta stock. Si se cancela, la anula y devuelve el stock.
create or replace function registrar_venta() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_items jsonb; v_cost int; v_net int := round(new.total / 1.19);
  v_method text := coalesce(new.payment_method, 'transferencia');
  v_signo int := 0;
begin
  if new.paid_at is not null and not exists (select 1 from sales where order_id = new.id and status = 'vigente') then
    select jsonb_agg(i || jsonb_build_object('cost', c.cost)),
           case when bool_and(c.cost is not null) then sum(c.cost * (i->>'qty')::int) end
      into v_items, v_cost
      from jsonb_array_elements(new.items) i left join product_costs c on c.product_id = (i->>'id')::uuid;
    insert into sales (order_id, channel, payment_method, items, total, net, iva, cost, doc_type)
    values (new.id, new.channel, v_method, v_items, new.total, v_net, new.total - v_net, v_cost,
            case when v_method = 'tarjeta' then 'voucher' else 'boleta' end)
    on conflict (order_id) do update set status = 'vigente';
    v_signo := -1;
  elsif new.status in ('rechazado', 'cancelado') then
    update sales set status = 'anulada' where order_id = new.id and status = 'vigente';
    if found then v_signo := 1; end if;
  end if;
  if v_signo <> 0 then
    update products p set stock = greatest(0, p.stock + v_signo * q.qty)
    from (select (i->>'id')::uuid id, sum((i->>'qty')::int)::int qty from jsonb_array_elements(new.items) i group by 1) q
    where p.id = q.id;
  end if;
  return new;
end $$;
create trigger pedidos_venta after insert or update on orders for each row execute function registrar_venta();

-- Anota en el historial los cambios de pedidos, productos, costos, boletas y administradores.
create or replace function anotar() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  a text; d text; v_user uuid := auth.uid(); v_otro text := 'Sistema';
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  r jsonb := coalesce(n, o);
begin
  if tg_table_name = 'orders' then
    d := 'Pedido ' || upper(left(r->>'id', 8)) || ' de ' || coalesce(r->'customer'->>'name', 'Cliente');
    if tg_op = 'INSERT' then
      v_otro := 'Cliente'; a := case when r->>'channel' = 'tienda' then 'Registró una venta' else 'Hizo un pedido' end;
    else
      v_otro := case when o->>'delivered_at' is null and n->>'delivered_at' is not null then n->>'delivered_by' else 'Mercado Pago' end;
      a := concat_ws(', ',
        case when o->>'status' <> n->>'status' and n->>'status' in ('cancelado', 'rechazado', 'pendiente') then 'Cambió el pedido a ' || (n->>'status') end,
        case when o->>'paid_at' is null and n->>'paid_at' is not null then 'Confirmó el pago' end,
        case when o->>'shipped_at' is null and n->>'shipped_at' is not null then 'Registró el envío' end,
        case when o->>'delivered_at' is null and n->>'delivered_at' is not null then 'Confirmó la entrega' end);
    end if;
  elsif tg_table_name = 'products' then
    d := r->>'name';
    if tg_op = 'UPDATE' and (o - 'stock') = (n - 'stock') and (o->>'stock' = n->>'stock' or pg_trigger_depth() > 1) then return null; end if;
    a := case tg_op when 'INSERT' then 'Agregó un producto' when 'DELETE' then 'Borró un producto' else 'Editó un producto' end;
    if tg_op = 'UPDATE' and o->>'price' <> n->>'price' then d := d || ': venta de ' || (o->>'price') || ' a ' || (n->>'price'); end if;
    if tg_op = 'UPDATE' and o->>'stock' <> n->>'stock' then d := d || ', stock de ' || (o->>'stock') || ' a ' || (n->>'stock'); end if;
  elsif tg_table_name = 'product_costs' then
    if tg_op = 'UPDATE' and o->>'cost' = n->>'cost' then return null; end if;
    select name into d from products where id = (r->>'product_id')::uuid;
    if d is null then return null; end if;
    a := 'Cambió un costo'; d := d || ': ' || coalesce(n->>'cost', 'sin costo');
  elsif tg_table_name = 'sales' then
    if o->>'folio' is not distinct from n->>'folio' and o->>'doc_type' = n->>'doc_type' then return null; end if;
    a := 'Cambió la boleta'; d := 'Pedido ' || upper(left(r->>'order_id', 8)) || ': ' || (n->>'doc_type') || coalesce(' N° ' || (n->>'folio'), '');
  elsif tg_table_name = 'staff' then
    v_user := coalesce(v_user, (r->>'invited_by')::uuid); d := r->>'name';
    a := case when tg_op = 'INSERT' then 'Agregó un administrador' when o->>'active' <> n->>'active' then case when (n->>'active')::boolean then 'Activó un administrador' else 'Desactivó un administrador' end end;
  end if;
  if nullif(a, '') is not null then
    insert into activity (user_id, who, action, detail) values (v_user, coalesce((select name from staff where user_id = v_user), v_otro), a, d);
  end if;
  return null;
end $$;
create trigger pedidos_historial after insert or update on orders for each row execute function anotar();
create trigger productos_historial after insert or update or delete on products for each row execute function anotar();
create trigger costos_historial after insert or update or delete on product_costs for each row execute function anotar();
create trigger ventas_historial after update on sales for each row execute function anotar();
create trigger admins_historial after insert or update on staff for each row execute function anotar();

revoke execute on function quien(text), sellar_pedido(), anotar(), guardar_cliente(), registrar_venta() from public, anon, authenticated;
-- El stock ahora lo descuenta registrar_venta; así no se descuenta dos veces.
drop function if exists descontar_stock(jsonb);

-- PDF de las boletas: espacio privado. El cliente lo abre con un enlace temporal desde su ticket.
insert into storage.buckets (id, name, public) values ('boletas', 'boletas', false) on conflict do nothing;
create policy "admin boletas" on storage.objects for all to authenticated
  using (bucket_id = 'boletas' and is_staff()) with check (bucket_id = 'boletas' and is_staff());
