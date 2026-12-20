-- Casa Lote: tienda + panel de dropshipping.
-- Pégalo en Supabase → SQL Editor → Run.
-- Envío, moneda y métodos de pago salen de la tabla public.shop_settings (una sola fila).
-- El instalador (/setup) la rellena con los mismos valores que usa la web
-- (src/domain/pricing/pricing.ts lee de la configuración instalada). Por defecto: 4,90 €
-- por debajo de 50 €, gratis desde 50 €, transferencia y contra entrega activas.

create extension if not exists pgcrypto;

create sequence if not exists public.order_number_seq start 1000;

create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact_email text not null,
  country text not null,
  lead_days integer not null,
  notes text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint suppliers_name_len check (char_length(name) between 2 and 80),
  constraint suppliers_country_len check (char_length(country) between 2 and 40),
  constraint suppliers_lead check (lead_days between 1 and 90),
  constraint suppliers_notes_len check (char_length(notes) <= 500)
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers (id) on delete restrict,
  name text not null,
  slug text not null unique,
  description text not null,
  category text not null,
  image_url text not null default '',
  motif text not null,
  swatch text not null,
  supplier_sku text not null,
  cost_cents integer not null,
  price_cents integer not null,
  lead_days integer not null,
  supplier_stock text not null,
  active boolean not null default true,
  featured boolean not null default false,
  created_at timestamptz not null default now(),
  constraint products_name_len check (char_length(name) between 2 and 80),
  constraint products_slug check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint products_description_len check (char_length(description) between 10 and 600),
  constraint products_category_len check (char_length(category) between 2 and 40),
  constraint products_sku_len check (char_length(supplier_sku) between 2 and 40),
  constraint products_money check (price_cents > 0 and cost_cents >= 0),
  constraint products_lead check (lead_days between 1 and 90),
  constraint products_stock check (supplier_stock in ('disponible', 'bajo', 'agotado')),
  constraint products_swatch check (swatch ~ '^#[0-9a-fA-F]{6}$'),
  constraint products_motif check (motif in ('lamp', 'cup', 'notebook', 'soap', 'bag', 'candle', 'earring', 'blanket'))
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  status text not null default 'nuevo',
  customer_name text not null,
  customer_email text not null,
  customer_phone text not null default '',
  address_line text not null,
  city text not null,
  postal_code text not null,
  country text not null default 'España',
  notes text not null default '',
  payment_method text not null,
  subtotal_cents integer not null,
  shipping_cents integer not null,
  total_cents integer not null,
  cost_cents integer not null,
  supplier_ref text not null default '',
  created_at timestamptz not null default now(),
  constraint orders_status check (status in ('nuevo', 'pagado', 'al_proveedor', 'en_transito', 'entregado', 'cancelado')),
  constraint orders_payment check (payment_method in ('transferencia', 'contra_entrega')),
  constraint orders_money check (
    subtotal_cents >= 0
    and shipping_cents >= 0
    and cost_cents >= 0
    and total_cents = subtotal_cents + shipping_cents
  ),
  constraint orders_name_len check (char_length(customer_name) between 2 and 80),
  constraint orders_address_len check (char_length(address_line) between 4 and 160),
  constraint orders_city_len check (char_length(city) between 2 and 80),
  constraint orders_postal_len check (char_length(postal_code) between 3 and 12),
  constraint orders_notes_len check (char_length(notes) <= 500),
  constraint orders_ref_len check (char_length(supplier_ref) <= 80)
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete restrict,
  supplier_id uuid not null references public.suppliers (id) on delete restrict,
  name text not null,
  supplier_sku text not null,
  qty integer not null,
  unit_price_cents integer not null,
  unit_cost_cents integer not null,
  constraint order_items_qty check (qty between 1 and 20),
  constraint order_items_money check (unit_price_cents >= 0 and unit_cost_cents >= 0)
);

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'customer',
  created_at timestamptz not null default now(),
  constraint profiles_role check (role in ('admin', 'customer'))
);

create table if not exists public.shop_settings (
  id boolean primary key default true,
  currency text not null default 'EUR',
  shipping_cents integer not null default 490,
  free_shipping_from_cents integer not null default 5000,
  transfer_enabled boolean not null default true,
  cod_enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  constraint shop_settings_single_row check (id),
  constraint shop_settings_currency check (currency in ('EUR', 'USD', 'GBP', 'MXN')),
  constraint shop_settings_money check (
    shipping_cents between 0 and 100000
    and free_shipping_from_cents between 0 and 10000000
  ),
  constraint shop_settings_payment check (transfer_enabled or cod_enabled)
);

insert into public.shop_settings (id) values (true) on conflict (id) do nothing;

-- Intentos fallidos de lookup_order: sirven para frenar la fuerza bruta (ver lookup_order).
create table if not exists public.lookup_attempts (
  id bigint generated always as identity primary key,
  ip text not null,
  order_number text not null,
  attempted_at timestamptz not null default now()
);

create index if not exists lookup_attempts_ip_idx on public.lookup_attempts (ip, attempted_at desc);
create index if not exists lookup_attempts_number_idx on public.lookup_attempts (order_number, attempted_at desc);

create index if not exists products_supplier_idx on public.products (supplier_id);
create index if not exists orders_created_idx on public.orders (created_at desc);
create index if not exists orders_status_idx on public.orders (status);
create index if not exists order_items_order_idx on public.order_items (order_id);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.casa_lote_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, role)
  values (new.id, 'customer')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists casa_lote_on_auth_user_created on auth.users;
create trigger casa_lote_on_auth_user_created
  after insert on auth.users
  for each row execute function public.casa_lote_handle_new_user();

create or replace function public.place_order(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  item jsonb;
  product public.products%rowtype;
  product_uuid uuid;
  qty integer;
  subtotal integer := 0;
  cost integer := 0;
  shipping integer;
  total integer;
  new_id uuid := gen_random_uuid();
  new_number text;
  built_items jsonb := '[]'::jsonb;
  line jsonb;
  customer_email text;
  customer_name text;
  address_line text;
  city text;
  postal_code text;
  country text;
  notes text;
  phone text;
  payment text;
  settings public.shop_settings%rowtype;
begin
  if payload->'items' is null or jsonb_typeof(payload->'items') <> 'array' or jsonb_array_length(payload->'items') = 0 then
    raise exception 'La cesta está vacía.';
  end if;
  if jsonb_array_length(payload->'items') > 30 then
    raise exception 'Hay demasiadas líneas en la cesta.';
  end if;

  customer_email := lower(trim(coalesce(payload->>'customer_email', '')));
  customer_name := trim(coalesce(payload->>'customer_name', ''));
  address_line := trim(coalesce(payload->>'address_line', ''));
  city := trim(coalesce(payload->>'city', ''));
  postal_code := trim(coalesce(payload->>'postal_code', ''));
  country := coalesce(nullif(trim(coalesce(payload->>'country', '')), ''), 'España');
  notes := trim(coalesce(payload->>'notes', ''));
  phone := trim(coalesce(payload->>'customer_phone', ''));
  payment := payload->>'payment_method';

  if customer_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(customer_email) > 120 then
    raise exception 'El correo no es válido.';
  end if;
  if char_length(customer_name) < 2 or char_length(customer_name) > 80 then
    raise exception 'Escribe el nombre de quien recibe.';
  end if;
  if char_length(phone) > 30 then
    raise exception 'El teléfono es demasiado largo.';
  end if;
  if char_length(address_line) < 4 or char_length(address_line) > 160 then
    raise exception 'Escribe la dirección.';
  end if;
  if char_length(city) < 2 or char_length(city) > 80 then
    raise exception 'Escribe la ciudad.';
  end if;
  if char_length(postal_code) < 3 or char_length(postal_code) > 12 then
    raise exception 'Escribe el código postal.';
  end if;
  if char_length(country) < 2 or char_length(country) > 40 then
    raise exception 'Escribe el país.';
  end if;
  if char_length(notes) > 500 then
    raise exception 'La nota es demasiado larga.';
  end if;
  if payment is null or payment not in ('transferencia', 'contra_entrega') then
    raise exception 'Elige cómo vas a pagar.';
  end if;

  select * into settings from public.shop_settings where id;
  if not found then
    settings.shipping_cents := 490;
    settings.free_shipping_from_cents := 5000;
    settings.transfer_enabled := true;
    settings.cod_enabled := true;
  end if;
  if (payment = 'transferencia' and not settings.transfer_enabled)
     or (payment = 'contra_entrega' and not settings.cod_enabled) then
    raise exception 'Ese método de pago no está disponible en esta tienda.';
  end if;

  for item in select value from jsonb_array_elements(payload->'items')
  loop
    begin
      product_uuid := (item->>'product_id')::uuid;
      qty := (item->>'qty')::integer;
    exception when invalid_text_representation then
      raise exception 'Hay una pieza que no reconozco.';
    end;
    if qty is null or qty < 1 or qty > 20 then
      raise exception 'La cantidad tiene que estar entre 1 y 20.';
    end if;

    select * into product from public.products where id = product_uuid;
    if not found or not product.active then
      raise exception 'Hay una pieza que ya no está a la venta.';
    end if;
    if product.supplier_stock = 'agotado' then
      raise exception 'Ahora mismo no hay «%» en el taller.', product.name;
    end if;

    subtotal := subtotal + product.price_cents * qty;
    cost := cost + product.cost_cents * qty;
    line := jsonb_build_object(
      'id', gen_random_uuid(),
      'product_id', product.id,
      'supplier_id', product.supplier_id,
      'name', product.name,
      'supplier_sku', product.supplier_sku,
      'qty', qty,
      'unit_price_cents', product.price_cents,
      'unit_cost_cents', product.cost_cents
    );
    built_items := built_items || jsonb_build_array(line);
  end loop;

  shipping := case when subtotal >= settings.free_shipping_from_cents then 0 else settings.shipping_cents end;
  total := subtotal + shipping;
  new_number := 'CL-' || to_char(now() at time zone 'utc', 'YYMM') || '-' || lpad(nextval('public.order_number_seq')::text, 4, '0');

  insert into public.orders (
    id, number, status, customer_name, customer_email, customer_phone,
    address_line, city, postal_code, country, notes, payment_method,
    subtotal_cents, shipping_cents, total_cents, cost_cents, supplier_ref
  ) values (
    new_id, new_number, 'nuevo',
    customer_name, customer_email, phone,
    address_line, city, postal_code, country, notes, payment,
    subtotal, shipping, total, cost, ''
  );

  insert into public.order_items (
    id, order_id, product_id, supplier_id, name, supplier_sku, qty, unit_price_cents, unit_cost_cents
  )
  select
    (elem->>'id')::uuid,
    new_id,
    (elem->>'product_id')::uuid,
    (elem->>'supplier_id')::uuid,
    elem->>'name',
    elem->>'supplier_sku',
    (elem->>'qty')::integer,
    (elem->>'unit_price_cents')::integer,
    (elem->>'unit_cost_cents')::integer
  from jsonb_array_elements(built_items) as elem;

  return jsonb_build_object(
    'id', new_id,
    'number', new_number,
    'status', 'nuevo',
    'customer_name', customer_name,
    'customer_email', customer_email,
    'customer_phone', phone,
    'address_line', address_line,
    'city', city,
    'postal_code', postal_code,
    'country', country,
    'notes', notes,
    'payment_method', payment,
    'subtotal_cents', subtotal,
    'shipping_cents', shipping,
    'total_cents', total,
    'cost_cents', cost,
    'supplier_ref', '',
    'created_at', now(),
    'items', built_items
  );
end;
$$;

-- Límite de intentos: tras 8 búsquedas fallidas en 10 minutos desde la misma IP,
-- o 8 sobre el mismo número de pedido (sea cual sea la IP), responde con error.
-- Solo cuentan las búsquedas fallidas: quien acierta no gasta intentos.
-- La IP sale de la cabecera X-Forwarded-For que añade PostgREST; esa cabecera la puede
-- falsear quien llama, así que el límite por número es el que de verdad frena la
-- enumeración de correos. Para un límite global fiable, pon también un rate limit en
-- el borde (Cloudflare) delante de la API de Supabase.
create or replace function public.lookup_order(p_number text, p_email text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  found_order public.orders%rowtype;
  wanted_number text := upper(trim(coalesce(p_number, '')));
  caller_ip text;
  recent_by_ip integer;
  recent_by_number integer;
begin
  begin
    caller_ip := coalesce(
      nullif(trim(split_part(coalesce(current_setting('request.headers', true)::json->>'x-forwarded-for', ''), ',', 1)), ''),
      'desconocida'
    );
  exception when others then
    caller_ip := 'desconocida';
  end;

  delete from public.lookup_attempts where attempted_at < now() - interval '1 hour';

  select count(*) into recent_by_ip
  from public.lookup_attempts
  where ip = caller_ip and attempted_at > now() - interval '10 minutes';

  select count(*) into recent_by_number
  from public.lookup_attempts
  where order_number = left(wanted_number, 40) and attempted_at > now() - interval '10 minutes';

  if recent_by_ip >= 8 or recent_by_number >= 8 then
    raise exception 'Demasiados intentos. Espera unos minutos y vuelve a probar.';
  end if;

  select * into found_order
  from public.orders
  where upper(number) = wanted_number
    and customer_email = lower(trim(coalesce(p_email, '')));

  if not found then
    insert into public.lookup_attempts (ip, order_number) values (caller_ip, left(wanted_number, 40));
    return null;
  end if;

  return jsonb_build_object(
    'number', found_order.number,
    'status', found_order.status,
    'created_at', found_order.created_at,
    'total_cents', found_order.total_cents,
    'customer_name', found_order.customer_name,
    'city', found_order.city,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('name', name, 'qty', qty) order by name)
      from public.order_items
      where order_id = found_order.id
    ), '[]'::jsonb)
  );
end;
$$;

-- Convierte en admin al usuario que llama, pero solo mientras no exista ningún admin.
-- Lo usa el asistente de /setup justo después de crear la cuenta. Una vez hay un
-- admin, la función rechaza a cualquiera. Ejecuta el esquema e instala seguidos:
-- mientras no haya admin, cualquier usuario registrado podría reclamarlo.
create or replace function public.claim_first_admin()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Inicia sesión antes de reclamar el administrador.';
  end if;

  perform pg_advisory_xact_lock(hashtext('casa_lote_claim_first_admin'));

  if exists (select 1 from public.profiles where role = 'admin') then
    raise exception 'Ya existe un administrador en este proyecto.';
  end if;

  insert into public.profiles (id, role) values (auth.uid(), 'admin')
  on conflict (id) do update set role = 'admin';
  return true;
end;
$$;

revoke all on function public.is_admin() from public, anon, authenticated;
revoke all on function public.casa_lote_handle_new_user() from public, anon, authenticated;
revoke all on function public.place_order(jsonb) from public, anon, authenticated;
revoke all on function public.lookup_order(text, text) from public, anon, authenticated;
revoke all on function public.claim_first_admin() from public, anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.place_order(jsonb) to anon, authenticated;
grant execute on function public.lookup_order(text, text) to anon, authenticated;
grant execute on function public.claim_first_admin() to authenticated;

-- Limpieza diaria que lanza el cron del Worker (worker/cron.ts, docs/contracts/cron.md).
-- Solo la service role puede ejecutarla. Si existe public.stock_reservations (con
-- expires_at), borra también las reservas caducadas.
create or replace function public.cleanup_expired()
returns jsonb
language plpgsql
security definer
set search_path = public
as $
declare
  attempts_deleted integer := 0;
  reservations_deleted integer := 0;
begin
  delete from public.lookup_attempts where attempted_at < now() - interval '1 day';
  get diagnostics attempts_deleted = row_count;

  if to_regclass('public.stock_reservations') is not null then
    execute 'delete from public.stock_reservations where expires_at < now()';
    get diagnostics reservations_deleted = row_count;
  end if;

  return jsonb_build_object(
    'lookup_attempts', attempts_deleted,
    'stock_reservations', reservations_deleted
  );
end;
$;

revoke all on function public.cleanup_expired() from public, anon, authenticated;
grant execute on function public.cleanup_expired() to service_role;

alter table public.suppliers enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.profiles enable row level security;
alter table public.shop_settings enable row level security;
alter table public.lookup_attempts enable row level security;

drop policy if exists "admin proveedores" on public.suppliers;
create policy "admin proveedores" on public.suppliers
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "lectura publica de piezas activas" on public.products;
create policy "lectura publica de piezas activas" on public.products
  for select to anon, authenticated
  using (active = true or public.is_admin());

drop policy if exists "admin escribe piezas" on public.products;
create policy "admin escribe piezas" on public.products
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "admin pedidos" on public.orders;
create policy "admin pedidos" on public.orders
  for select to authenticated
  using (public.is_admin());

drop policy if exists "admin actualiza pedidos" on public.orders;
create policy "admin actualiza pedidos" on public.orders
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "admin lineas" on public.order_items;
create policy "admin lineas" on public.order_items
  for select to authenticated
  using (public.is_admin());

drop policy if exists "lectura publica de ajustes" on public.shop_settings;
create policy "lectura publica de ajustes" on public.shop_settings
  for select to anon, authenticated
  using (true);

drop policy if exists "admin escribe ajustes" on public.shop_settings;
create policy "admin escribe ajustes" on public.shop_settings
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "leer el propio perfil" on public.profiles;
create policy "leer el propio perfil" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

revoke all on public.products from anon, authenticated;
revoke all on public.suppliers from anon, authenticated;
revoke all on public.orders from anon, authenticated;
revoke all on public.order_items from anon, authenticated;
revoke all on public.profiles from anon, authenticated;
revoke all on public.shop_settings from anon, authenticated;
revoke all on public.lookup_attempts from anon, authenticated;

grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;
grant select, insert, update, delete on public.suppliers to authenticated;
grant select, update on public.orders to authenticated;
grant select on public.order_items to authenticated;
grant select on public.profiles to authenticated;
grant select on public.shop_settings to anon, authenticated;
grant insert, update on public.shop_settings to authenticated;

insert into public.profiles (id, role)
select id, 'customer' from auth.users
on conflict (id) do nothing;

insert into public.suppliers (id, name, contact_email, country, lead_days, notes) values
  ('11111111-1111-4111-8111-111111111111', 'Barro y Luz', 'pedidos@barroyluz.example', 'España', 4, 'Cerámica y latón. Pide con el SKU y la dirección del cliente.'),
  ('22222222-2222-4222-8222-222222222222', 'Oficina Lino', 'hola@oficinalino.example', 'Portugal', 5, 'Papel y textil. Sale de Oporto.'),
  ('33333333-3333-4333-8333-333333333333', 'Botica Menor', 'ciao@boticamenor.example', 'Italia', 7, 'Jabón y velas.')
on conflict (id) do nothing;

insert into public.products (
  id, supplier_id, name, slug, description, category, motif, swatch, supplier_sku,
  cost_cents, price_cents, lead_days, supplier_stock, active, featured
) values
  ('10000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Lámpara de mesa Arcilla', 'lampara-de-mesa-arcilla', 'Pantalla de barro claro y base baja. Da una luz de mesilla, cálida, no de oficina.', 'Hogar', 'lamp', '#e7d2c3', 'BL-LAMP', 1800, 4200, 4, 'disponible', true, true),
  ('10000000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'Taza de esmalte verde', 'taza-de-esmalte-verde', 'Esmalte grueso y asa generosa. El taller dice que puede ir al lavavajillas.', 'Cocina', 'cup', '#c9d5c4', 'BL-TAZA', 600, 1800, 4, 'disponible', true, false),
  ('10000000-0000-4000-8000-000000000003', '22222222-2222-4222-8222-222222222222', 'Cuaderno de lino', 'cuaderno-de-lino', 'Tapas rígidas forradas en lino crudo y 96 páginas en blanco.', 'Papelería', 'notebook', '#efe6d6', 'OL-CUAD', 400, 1400, 5, 'bajo', true, false),
  ('10000000-0000-4000-8000-000000000004', '33333333-3333-4333-8333-333333333333', 'Jabón de oliva', 'jabon-de-oliva', 'Pastilla pequeña, hecha en frío y sin perfume añadido.', 'Cuidado', 'soap', '#d7e3df', 'BM-JAB', 250, 900, 7, 'disponible', true, false),
  ('10000000-0000-4000-8000-000000000005', '22222222-2222-4222-8222-222222222222', 'Bolsa de lona cruda', 'bolsa-de-lona-cruda', 'Asas largas, una costura vista y un bolsillo interior. Cabe un libro y el diario.', 'Bolsos', 'bag', '#e4d3c4', 'OL-BOLSA', 1200, 3600, 5, 'disponible', true, true),
  ('10000000-0000-4000-8000-000000000006', '33333333-3333-4333-8333-333333333333', 'Vela de cera de soja', 'vela-de-cera-de-soja', 'Vaso de vidrio ámbar, mecha de algodón y unas cuarenta horas de llama.', 'Hogar', 'candle', '#f0e2c8', 'BM-VELA', 500, 1600, 7, 'disponible', true, false),
  ('10000000-0000-4000-8000-000000000007', '11111111-1111-4111-8111-111111111111', 'Pendientes de latón', 'pendientes-de-laton', 'Aro pequeño con cierre de presión. Hechos a mano, así que cada par varía un poco.', 'Joyería', 'earring', '#eadfdf', 'BL-PEND', 900, 2800, 4, 'bajo', true, true),
  ('10000000-0000-4000-8000-000000000008', '22222222-2222-4222-8222-222222222222', 'Manta de lana', 'manta-de-lana', 'Cuadros suaves, tamaño butaca. Pesa, abriga y no parece de catálogo.', 'Textil', 'blanket', '#d9cfc4', 'OL-MANTA', 2900, 6800, 5, 'disponible', true, true)
on conflict (id) do nothing;

-- Ajustes de la tienda (el asistente de /setup los escribe con la sesión del admin).
-- Si creaste el administrador a mano, ejecútalo tú con tus valores:
-- insert into public.shop_settings (id, currency, shipping_cents, free_shipping_from_cents, transfer_enabled, cod_enabled)
-- values (true, 'EUR', 490, 5000, true, true)
-- on conflict (id) do update set
--   currency = excluded.currency,
--   shipping_cents = excluded.shipping_cents,
--   free_shipping_from_cents = excluded.free_shipping_from_cents,
--   transfer_enabled = excluded.transfer_enabled,
--   cod_enabled = excluded.cod_enabled,
--   updated_at = now();

-- Después de crear tu usuario en Authentication → Users, hazlo admin
-- (o deja que el asistente de /setup lo haga con claim_first_admin):
-- update public.profiles
-- set role = 'admin'
-- where id = (select id from auth.users where email = 'tu@correo.com');

-- ---------------------------------------------------------------------------
-- Newsletter: alta anónima con consentimiento, lectura solo para admins.
-- confirmed_at queda vacío hasta que exista el doble opt-in (requiere emails).
-- ---------------------------------------------------------------------------
create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  consent_at timestamptz not null default now(),
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint newsletter_email_format check (
    email = lower(email) and char_length(email) <= 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$'
  )
);
create unique index if not exists newsletter_subscribers_email_key on public.newsletter_subscribers (email);

alter table public.newsletter_subscribers enable row level security;

drop policy if exists "alta anonima en la newsletter" on public.newsletter_subscribers;
create policy "alta anonima en la newsletter" on public.newsletter_subscribers
  for insert to anon, authenticated
  with check (confirmed_at is null);

drop policy if exists "admin lee la newsletter" on public.newsletter_subscribers;
create policy "admin lee la newsletter" on public.newsletter_subscribers
  for select to authenticated
  using (public.is_admin());

drop policy if exists "admin borra de la newsletter" on public.newsletter_subscribers;
create policy "admin borra de la newsletter" on public.newsletter_subscribers
  for delete to authenticated
  using (public.is_admin());

revoke all on public.newsletter_subscribers from anon, authenticated;
grant insert (email, consent_at) on public.newsletter_subscribers to anon, authenticated;
grant select, delete on public.newsletter_subscribers to authenticated;
