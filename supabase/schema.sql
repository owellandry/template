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

-- ===== Fase 2 · tienda: stock, variantes, fotos, cupones, envío por zona, devoluciones =====
-- Todo es idempotente: se puede volver a ejecutar sin perder datos.

alter table public.products add column if not exists images text[] not null default '{}';
alter table public.products add column if not exists stock integer;
alter table public.products drop constraint if exists products_stock_nonneg;
alter table public.products add constraint products_stock_nonneg check (stock is null or stock between 0 and 100000);
alter table public.products drop constraint if exists products_images_max;
alter table public.products add constraint products_images_max check (cardinality(images) <= 8);

-- Variantes (talla, color) con precio y stock propios. stock null = sin control de stock.
create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  size text not null default '',
  color text not null default '',
  supplier_sku text not null,
  cost_cents integer not null,
  price_cents integer not null,
  stock integer,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  constraint product_variants_label check (char_length(size) <= 20 and char_length(color) <= 30 and char_length(size) + char_length(color) > 0),
  constraint product_variants_sku_len check (char_length(supplier_sku) between 2 and 40),
  constraint product_variants_money check (price_cents > 0 and cost_cents >= 0),
  constraint product_variants_stock check (stock is null or stock between 0 and 100000)
);

create index if not exists product_variants_product_idx on public.product_variants (product_id, position);

alter table public.orders add column if not exists payment_ref text not null default '';
alter table public.orders add column if not exists shipping_method text not null default 'envio';
alter table public.orders add column if not exists shipping_zone text not null default '';
alter table public.orders add column if not exists coupon_code text not null default '';
alter table public.orders add column if not exists discount_cents integer not null default 0;

alter table public.orders drop constraint if exists orders_status;
alter table public.orders add constraint orders_status check (
  status in ('nuevo', 'pagado', 'al_proveedor', 'en_transito', 'entregado', 'cancelado', 'devolucion', 'reembolsado')
);
alter table public.orders drop constraint if exists orders_payment;
alter table public.orders add constraint orders_payment check (payment_method in ('transferencia', 'contra_entrega', 'tarjeta'));
alter table public.orders drop constraint if exists orders_shipping_method;
alter table public.orders add constraint orders_shipping_method check (shipping_method in ('envio', 'recogida'));
alter table public.orders drop constraint if exists orders_money;
alter table public.orders add constraint orders_money check (
  subtotal_cents >= 0
  and discount_cents >= 0
  and discount_cents <= subtotal_cents
  and shipping_cents >= 0
  and cost_cents >= 0
  and total_cents = subtotal_cents - discount_cents + shipping_cents
);

alter table public.order_items add column if not exists variant_id uuid references public.product_variants (id) on delete set null;
alter table public.order_items add column if not exists variant_label text not null default '';

-- Cupones. Solo el admin los lee; la tienda los comprueba con check_coupon() y place_order().
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  kind text not null,
  value integer not null,
  min_subtotal_cents integer not null default 0,
  expires_at timestamptz,
  max_uses integer,
  used_count integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint coupons_code check (code ~ '^[A-Z0-9_-]{3,24}$'),
  constraint coupons_kind check (kind in ('percent', 'fixed')),
  constraint coupons_value check (
    (kind = 'percent' and value between 1 and 100)
    or (kind = 'fixed' and value between 1 and 10000000)
  ),
  constraint coupons_min check (min_subtotal_cents between 0 and 10000000),
  constraint coupons_uses check ((max_uses is null or max_uses >= 1) and used_count >= 0)
);

-- Devoluciones: una por pedido. El cliente la pide con request_return(), el admin la resuelve con resolve_return().
create table if not exists public.order_returns (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete cascade,
  reason text not null,
  comment text not null default '',
  status text not null default 'solicitada',
  note text not null default '',
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  constraint order_returns_reason check (reason in ('defectuoso', 'no_es_lo_esperado', 'talla', 'llego_tarde', 'otro')),
  constraint order_returns_status check (status in ('solicitada', 'reembolsada', 'rechazada')),
  constraint order_returns_comment_len check (char_length(comment) <= 500),
  constraint order_returns_note_len check (char_length(note) <= 300)
);

-- Envío por zona (JSON, ver src/domain/shipping/shipping.ts) y pago con tarjeta.
-- shipping_config null = tarifas por defecto derivadas de shipping_cents / free_shipping_from_cents.
alter table public.shop_settings add column if not exists shipping_config jsonb;
alter table public.shop_settings add column if not exists card_enabled boolean not null default false;

-- Minúsculas y sin tildes (para comparar países).
create or replace function public.casa_lote_norm(value text)
returns text
language sql
immutable
as $$
  select translate(lower(trim(coalesce(value, ''))), 'áàäâéèëêíìïîóòöôúùüûñç', 'aaaaeeeeiiiioooouuuunc');
$$;

-- Mismas tarifas por defecto que defaultShippingConfig() en TypeScript.
create or replace function public.casa_lote_default_shipping(base_cents integer, free_from integer)
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object(
    'zones', jsonb_build_object(
      'peninsula', jsonb_build_object('enabled', true, 'priceCents', base_cents, 'freeFromCents', free_from),
      'baleares', jsonb_build_object('enabled', true, 'priceCents', base_cents + 500,
        'freeFromCents', case when free_from > 0 then free_from * 2 else null end),
      'canarias', jsonb_build_object('enabled', true, 'priceCents', base_cents + 1000, 'freeFromCents', null),
      'ceuta_melilla', jsonb_build_object('enabled', true, 'priceCents', base_cents + 1000, 'freeFromCents', null)
    ),
    'countries', jsonb_build_array(
      jsonb_build_object('country', 'Portugal', 'enabled', true, 'priceCents', base_cents + 300,
        'freeFromCents', case when free_from > 0 then free_from * 2 else null end)
    ),
    'pickupEnabled', false,
    'pickupLabel', 'Recogida en tienda'
  );
$$;

-- Coste de envío y zona para un destino. Misma lógica que resolveRate() / shippingForRate().
create or replace function public.casa_lote_shipping_quote(
  cfg jsonb, p_country text, p_postal text, p_pickup boolean, p_subtotal integer
)
returns jsonb
language plpgsql
stable
as $$
declare
  country_key text := public.casa_lote_norm(coalesce(nullif(trim(coalesce(p_country, '')), ''), 'España'));
  prefix text := left(trim(coalesce(p_postal, '')), 2);
  zone text;
  rate jsonb;
  price integer;
  free_from integer;
begin
  if p_pickup then
    if coalesce((cfg->>'pickupEnabled')::boolean, false) is not true then
      raise exception 'La recogida en tienda no está disponible.';
    end if;
    return jsonb_build_object('cents', 0, 'zone', 'recogida');
  end if;

  if country_key in ('espana', 'spain', 'es', 'reino de espana') then
    zone := case prefix
      when '07' then 'baleares'
      when '35' then 'canarias'
      when '38' then 'canarias'
      when '51' then 'ceuta_melilla'
      when '52' then 'ceuta_melilla'
      else 'peninsula'
    end;
    rate := cfg->'zones'->zone;
  else
    zone := 'pais';
    select elem into rate
    from jsonb_array_elements(coalesce(cfg->'countries', '[]'::jsonb)) as elem
    where public.casa_lote_norm(elem->>'country') = country_key
    limit 1;
  end if;

  if rate is null or coalesce((rate->>'enabled')::boolean, true) is not true then
    raise exception 'Todavía no enviamos a ese destino.';
  end if;

  price := (rate->>'priceCents')::integer;
  free_from := case when jsonb_typeof(rate->'freeFromCents') = 'number' then (rate->>'freeFromCents')::integer else null end;
  if p_subtotal <= 0 or (free_from is not null and p_subtotal >= free_from) then
    return jsonb_build_object('cents', 0, 'zone', zone);
  end if;
  return jsonb_build_object('cents', price, 'zone', zone);
end;
$$;

-- Descuento de un cupón para un subtotal; lanza el motivo si no se puede usar.
create or replace function public.casa_lote_coupon_discount(c public.coupons, p_subtotal integer)
returns integer
language plpgsql
stable
as $$
declare
  raw bigint;
begin
  if not c.active then raise exception 'Ese cupón no está activo.'; end if;
  if c.expires_at is not null and c.expires_at < now() then raise exception 'Ese cupón ha caducado.'; end if;
  if c.max_uses is not null and c.used_count >= c.max_uses then
    raise exception 'Ese cupón ya se ha usado todas las veces posibles.';
  end if;
  if p_subtotal < c.min_subtotal_cents then
    raise exception 'Ese cupón vale a partir de % € de compra.', replace(to_char(c.min_subtotal_cents / 100.0, 'FM9999990.00'), '.', ',');
  end if;
  raw := case when c.kind = 'percent' then (p_subtotal::bigint * c.value) / 100 else c.value end;
  return greatest(0, least(p_subtotal, raw))::integer;
end;
$$;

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

-- Crea el pedido en una sola transacción. El servidor recalcula TODO (precios, descuento, envío);
-- del cliente solo se fía de qué piezas, cuántas, el cupón y cómo quiere recibirlo.
-- Stock: cada pieza o variante se bloquea (for update) en orden de id, se comprueba y se descuenta
-- antes de crear el pedido, así que dos compras a la vez no pueden vender lo mismo dos veces.
create or replace function public.place_order(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  item jsonb;
  product public.products%rowtype;
  variant public.product_variants%rowtype;
  coupon public.coupons%rowtype;
  product_uuid uuid;
  variant_uuid uuid;
  qty integer;
  unit_price integer;
  unit_cost integer;
  available integer;
  label text;
  display_name text;
  subtotal integer := 0;
  cost integer := 0;
  discount integer := 0;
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
  shipping_method text;
  pickup boolean;
  coupon_input text;
  shipping_cfg jsonb;
  shipping_result jsonb;
  shipping_zone text;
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
  shipping_method := coalesce(nullif(payload->>'shipping_method', ''), 'envio');
  if shipping_method not in ('envio', 'recogida') then
    raise exception 'Elige cómo quieres recibir el pedido.';
  end if;
  pickup := shipping_method = 'recogida';
  if pickup then
    address_line := coalesce(nullif(address_line, ''), 'Recogida en tienda');
    city := coalesce(nullif(city, ''), 'Recogida');
    postal_code := coalesce(nullif(postal_code, ''), '00000');
  end if;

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
  if payment is null or payment not in ('transferencia', 'contra_entrega', 'tarjeta') then
    raise exception 'Elige cómo vas a pagar.';
  end if;

  select * into settings from public.shop_settings where id;
  if not found then
    settings.shipping_cents := 490;
    settings.free_shipping_from_cents := 5000;
    settings.transfer_enabled := true;
    settings.cod_enabled := true;
    settings.card_enabled := false;
    settings.shipping_config := null;
  end if;
  if (payment = 'transferencia' and not settings.transfer_enabled)
     or (payment = 'contra_entrega' and not settings.cod_enabled)
     or (payment = 'tarjeta' and not settings.card_enabled) then
    raise exception 'Ese método de pago no está disponible en esta tienda.';
  end if;
  shipping_cfg := coalesce(
    settings.shipping_config,
    public.casa_lote_default_shipping(settings.shipping_cents, settings.free_shipping_from_cents)
  );

  -- Orden fijo (producto, variante) para que dos pedidos a la vez no se bloqueen entre sí.
  for item in
    select value from jsonb_array_elements(payload->'items')
    order by value->>'product_id', coalesce(value->>'variant_id', '')
  loop
    begin
      product_uuid := (item->>'product_id')::uuid;
      variant_uuid := nullif(item->>'variant_id', '')::uuid;
      qty := (item->>'qty')::integer;
    exception when invalid_text_representation then
      raise exception 'Hay una pieza que no reconozco.';
    end;
    if qty is null or qty < 1 or qty > 20 then
      raise exception 'La cantidad tiene que estar entre 1 y 20.';
    end if;

    select * into product from public.products where id = product_uuid for update;
    if not found or not product.active then
      raise exception 'Hay una pieza que ya no está a la venta.';
    end if;
    if product.supplier_stock = 'agotado' then
      raise exception 'Ahora mismo no hay «%» en el taller.', product.name;
    end if;

    label := '';
    if exists (select 1 from public.product_variants where product_id = product.id) then
      if variant_uuid is null then
        raise exception 'Elige talla y color de «%».', product.name;
      end if;
      select * into variant from public.product_variants
        where id = variant_uuid and product_id = product.id for update;
      if not found then
        raise exception 'Esa opción de «%» ya no está. Elige otra.', product.name;
      end if;
      unit_price := variant.price_cents;
      unit_cost := variant.cost_cents;
      available := variant.stock;
      label := concat_ws(' · ', nullif(variant.size, ''), nullif(variant.color, ''));
    else
      variant_uuid := null;
      unit_price := product.price_cents;
      unit_cost := product.cost_cents;
      available := product.stock;
    end if;

    display_name := case when label <> '' then product.name || ' (' || label || ')' else product.name end;
    if available is not null then
      if available <= 0 then
        raise exception '«%» se ha agotado.', display_name;
      elsif qty > available then
        if available = 1 then
          raise exception 'Solo queda 1 de «%».', display_name;
        end if;
        raise exception 'Solo quedan % de «%».', available, display_name;
      end if;
      if variant_uuid is not null then
        update public.product_variants set stock = stock - qty where id = variant_uuid;
      else
        update public.products set stock = stock - qty where id = product.id;
      end if;
    end if;

    subtotal := subtotal + unit_price * qty;
    cost := cost + unit_cost * qty;
    line := jsonb_build_object(
      'id', gen_random_uuid(),
      'product_id', product.id,
      'variant_id', variant_uuid,
      'variant_label', label,
      'supplier_id', product.supplier_id,
      'name', product.name,
      'supplier_sku', case when variant_uuid is not null then variant.supplier_sku else product.supplier_sku end,
      'qty', qty,
      'unit_price_cents', unit_price,
      'unit_cost_cents', unit_cost
    );
    built_items := built_items || jsonb_build_array(line);
  end loop;

  coupon_input := upper(regexp_replace(coalesce(payload->>'coupon_code', ''), '\s', '', 'g'));
  if coupon_input <> '' then
    select * into coupon from public.coupons where code = coupon_input for update;
    if not found then
      raise exception 'Ese cupón no existe.';
    end if;
    discount := public.casa_lote_coupon_discount(coupon, subtotal);
    update public.coupons set used_count = used_count + 1 where id = coupon.id;
  end if;

  shipping_result := public.casa_lote_shipping_quote(shipping_cfg, country, postal_code, pickup, subtotal - discount);
  shipping := (shipping_result->>'cents')::integer;
  shipping_zone := shipping_result->>'zone';
  total := subtotal - discount + shipping;
  new_number := 'CL-' || to_char(now() at time zone 'utc', 'YYMM') || '-' || lpad(nextval('public.order_number_seq')::text, 4, '0');

  insert into public.orders (
    id, number, status, customer_name, customer_email, customer_phone,
    address_line, city, postal_code, country, notes, payment_method,
    shipping_method, shipping_zone, coupon_code, discount_cents,
    subtotal_cents, shipping_cents, total_cents, cost_cents, supplier_ref, customer_id
  ) values (
    new_id, new_number, 'nuevo',
    customer_name, customer_email, phone,
    address_line, city, postal_code, country, notes, payment,
    shipping_method, shipping_zone, coalesce(coupon.code, ''), discount,
    subtotal, shipping, total, cost, '', auth.uid()
  );

  insert into public.order_items (
    id, order_id, product_id, variant_id, variant_label, supplier_id, name, supplier_sku,
    qty, unit_price_cents, unit_cost_cents
  )
  select
    (elem->>'id')::uuid,
    new_id,
    (elem->>'product_id')::uuid,
    nullif(elem->>'variant_id', '')::uuid,
    elem->>'variant_label',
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
    'payment_ref', '',
    'shipping_method', shipping_method,
    'shipping_zone', shipping_zone,
    'coupon_code', coalesce(coupon.code, ''),
    'discount_cents', discount,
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
    ), '[]'::jsonb),
    'return_request', (
      select jsonb_build_object('reason', reason, 'status', status, 'note', note, 'created_at', created_at)
      from public.order_returns
      where order_id = found_order.id
    )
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

-- ===== Fase 2 · funciones de cupones, devoluciones, stock y pago con tarjeta =====

-- Comprueba un código con el subtotal de la cesta (sin gastar un uso). Devuelve lo mínimo que necesita la tienda.
create or replace function public.check_coupon(p_code text, p_subtotal integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.coupons%rowtype;
  wanted text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'));
begin
  select * into c from public.coupons where code = wanted;
  if not found then
    raise exception 'Ese cupón no existe.';
  end if;
  perform public.casa_lote_coupon_discount(c, coalesce(p_subtotal, 0));
  return jsonb_build_object(
    'code', c.code,
    'kind', c.kind,
    'value', c.value,
    'min_subtotal_cents', c.min_subtotal_cents
  );
end;
$$;

-- Frena la fuerza bruta sobre número + correo (misma tabla y límites que lookup_order).
create or replace function public.casa_lote_guard_attempts(p_number text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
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
  select count(*) into recent_by_ip from public.lookup_attempts
    where ip = caller_ip and attempted_at > now() - interval '10 minutes';
  select count(*) into recent_by_number from public.lookup_attempts
    where order_number = left(upper(trim(coalesce(p_number, ''))), 40) and attempted_at > now() - interval '10 minutes';
  if recent_by_ip >= 8 or recent_by_number >= 8 then
    raise exception 'Demasiados intentos. Espera unos minutos y vuelve a probar.';
  end if;
end;
$$;

-- El cliente pide devolver un pedido entregado. Cambia el pedido a «devolucion».
create or replace function public.request_return(p_number text, p_email text, p_reason text, p_comment text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  found_order public.orders%rowtype;
  wanted_number text := upper(trim(coalesce(p_number, '')));
  clean_comment text := trim(coalesce(p_comment, ''));
  caller_ip text;
begin
  perform public.casa_lote_guard_attempts(wanted_number);

  select * into found_order from public.orders
    where upper(number) = wanted_number and customer_email = lower(trim(coalesce(p_email, '')))
    for update;
  if not found then
    begin
      caller_ip := coalesce(
        nullif(trim(split_part(coalesce(current_setting('request.headers', true)::json->>'x-forwarded-for', ''), ',', 1)), ''),
        'desconocida'
      );
    exception when others then
      caller_ip := 'desconocida';
    end;
    insert into public.lookup_attempts (ip, order_number) values (caller_ip, left(wanted_number, 40));
    raise exception 'No encuentro un pedido con esos datos.';
  end if;

  if p_reason is null or p_reason not in ('defectuoso', 'no_es_lo_esperado', 'talla', 'llego_tarde', 'otro') then
    raise exception 'Elige el motivo de la devolución.';
  end if;
  if char_length(clean_comment) > 500 then
    raise exception 'El comentario es demasiado largo.';
  end if;
  if p_reason = 'otro' and char_length(clean_comment) < 5 then
    raise exception 'Cuéntanos brevemente qué pasó.';
  end if;
  if exists (select 1 from public.order_returns where order_id = found_order.id) then
    raise exception 'Ya hay una devolución pedida para este pedido.';
  end if;
  if found_order.status <> 'entregado' then
    raise exception 'Solo se puede devolver un pedido que ya está entregado.';
  end if;

  insert into public.order_returns (order_id, reason, comment) values (found_order.id, p_reason, clean_comment);
  update public.orders set status = 'devolucion' where id = found_order.id;
end;
$$;

-- El admin resuelve la devolución. 'reembolsar' deja el pedido en «reembolsado» (el dinero se devuelve
-- fuera de la app, o desde Stripe); 'rechazar' lo devuelve a «entregado».
create or replace function public.resolve_return(p_order_id uuid, p_decision text, p_note text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  ret public.order_returns%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Solo el administrador puede resolver devoluciones.';
  end if;
  if p_decision not in ('reembolsar', 'rechazar') then
    raise exception 'La decisión no es válida.';
  end if;
  select * into ret from public.order_returns
    where order_id = p_order_id and status = 'solicitada' for update;
  if not found then
    raise exception 'Ese pedido no tiene una devolución pendiente.';
  end if;
  update public.order_returns
    set status = case when p_decision = 'reembolsar' then 'reembolsada' else 'rechazada' end,
        note = left(trim(coalesce(p_note, '')), 300),
        resolved_at = now()
    where id = ret.id;
  update public.orders
    set status = case when p_decision = 'reembolsar' then 'reembolsado' else 'entregado' end
    where id = p_order_id;
end;
$$;

-- Cancelar un pedido devuelve el stock y el uso del cupón; reabrir uno cancelado los vuelve a gastar.
create or replace function public.casa_lote_orders_restock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  it record;
  touched integer;
begin
  if new.status = old.status then
    return new;
  end if;

  if new.status = 'cancelado' and old.status <> 'cancelado' then
    for it in select * from public.order_items where order_id = new.id loop
      if it.variant_id is not null then
        update public.product_variants set stock = stock + it.qty where id = it.variant_id and stock is not null;
      else
        update public.products set stock = stock + it.qty where id = it.product_id and stock is not null;
      end if;
    end loop;
    if new.coupon_code <> '' then
      update public.coupons set used_count = greatest(used_count - 1, 0) where code = new.coupon_code;
    end if;
  elsif old.status = 'cancelado' and new.status <> 'cancelado' then
    for it in select * from public.order_items where order_id = new.id loop
      if it.variant_id is not null then
        update public.product_variants set stock = stock - it.qty
          where id = it.variant_id and (stock is null or stock >= it.qty);
      else
        update public.products set stock = stock - it.qty
          where id = it.product_id and (stock is null or stock >= it.qty);
      end if;
      get diagnostics touched = row_count;
      if touched = 0 then
        raise exception 'No hay stock para reabrir este pedido.';
      end if;
    end loop;
    if new.coupon_code <> '' then
      update public.coupons set used_count = used_count + 1 where code = new.coupon_code;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists casa_lote_orders_restock on public.orders;
create trigger casa_lote_orders_restock
  before update of status on public.orders
  for each row execute function public.casa_lote_orders_restock();

-- Pago con tarjeta. Solo las llama el Worker con la clave de servicio (service_role): ver
-- docs/contracts/payments.md. Son idempotentes porque Stripe puede repetir un evento.
create or replace function public.mark_order_paid(p_number text, p_payment_ref text, p_amount_cents integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  o public.orders%rowtype;
begin
  select * into o from public.orders where number = p_number for update;
  if not found then
    raise exception 'order_not_found';
  end if;
  if o.payment_method <> 'tarjeta' then
    raise exception 'order_not_payable';
  end if;
  if p_amount_cents is distinct from o.total_cents then
    raise exception 'amount_mismatch';
  end if;
  if o.status = 'nuevo' then
    update public.orders set status = 'pagado', payment_ref = left(coalesce(p_payment_ref, ''), 120)
      where id = o.id returning * into o;
  end if;
  return jsonb_build_object('number', o.number, 'status', o.status, 'payment_ref', o.payment_ref);
end;
$$;

-- Pago fallido o sesión caducada: cancela el pedido si sigue sin pagar (devuelve el stock con el trigger).
create or replace function public.release_unpaid_order(p_number text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  o public.orders%rowtype;
begin
  select * into o from public.orders where number = p_number for update;
  if not found then
    raise exception 'order_not_found';
  end if;
  if o.payment_method = 'tarjeta' and o.status = 'nuevo' then
    update public.orders set status = 'cancelado' where id = o.id returning * into o;
  end if;
  return jsonb_build_object('number', o.number, 'status', o.status);
end;
$$;

revoke all on function public.check_coupon(text, integer) from public, anon, authenticated;
revoke all on function public.casa_lote_guard_attempts(text) from public, anon, authenticated;
revoke all on function public.request_return(text, text, text, text) from public, anon, authenticated;
revoke all on function public.resolve_return(uuid, text, text) from public, anon, authenticated;
revoke all on function public.casa_lote_orders_restock() from public, anon, authenticated;
revoke all on function public.mark_order_paid(text, text, integer) from public, anon, authenticated;
revoke all on function public.release_unpaid_order(text) from public, anon, authenticated;
grant execute on function public.check_coupon(text, integer) to anon, authenticated;
grant execute on function public.request_return(text, text, text, text) to anon, authenticated;
grant execute on function public.resolve_return(uuid, text, text) to authenticated;
grant execute on function public.mark_order_paid(text, text, integer) to service_role;
grant execute on function public.release_unpaid_order(text) to service_role;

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

-- ===== Fase 2 · RLS, permisos y bucket de fotos =====
alter table public.product_variants enable row level security;
alter table public.coupons enable row level security;
alter table public.order_returns enable row level security;

drop policy if exists "lectura publica de variantes" on public.product_variants;
create policy "lectura publica de variantes" on public.product_variants
  for select to anon, authenticated
  using (
    public.is_admin()
    or exists (select 1 from public.products p where p.id = product_id and p.active = true)
  );

drop policy if exists "admin escribe variantes" on public.product_variants;
create policy "admin escribe variantes" on public.product_variants
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "admin cupones" on public.coupons;
create policy "admin cupones" on public.coupons
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "admin devoluciones" on public.order_returns;
create policy "admin devoluciones" on public.order_returns
  for select to authenticated
  using (public.is_admin());

revoke all on public.product_variants from anon, authenticated;
revoke all on public.coupons from anon, authenticated;
revoke all on public.order_returns from anon, authenticated;
grant select on public.product_variants to anon, authenticated;
grant insert, update, delete on public.product_variants to authenticated;
grant select, insert, update, delete on public.coupons to authenticated;
grant select on public.order_returns to authenticated;

-- Fotos de producto: lectura pública, escritura solo del admin. 3 MB por foto y solo imágenes.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 3145728, array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "lectura publica de fotos" on storage.objects;
create policy "lectura publica de fotos" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'product-images');

drop policy if exists "admin sube fotos" on storage.objects;
create policy "admin sube fotos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "admin cambia fotos" on storage.objects;
create policy "admin cambia fotos" on storage.objects
  for update to authenticated
  using (bucket_id = 'product-images' and public.is_admin())
  with check (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "admin borra fotos" on storage.objects;
create policy "admin borra fotos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-images' and public.is_admin());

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
-- Newsletter con doble opt-in: el alta pasa por el Worker (POST /api/newsletter/subscribe), que usa las
-- RPC newsletter_subscribe / newsletter_confirm / newsletter_unsubscribe con la service role. El insert
-- anónimo directo está cerrado: nadie puede apuntar correos ajenos sin que el dueño confirme.
-- confirmed_at queda vacío hasta que el suscriptor pulsa el enlace del correo.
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

-- Token secreto por suscriptor: sirve para confirmar y para darse de baja desde el correo.
alter table public.newsletter_subscribers add column if not exists token text not null
  default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
create unique index if not exists newsletter_subscribers_token_key on public.newsletter_subscribers (token);

drop policy if exists "alta anonima en la newsletter" on public.newsletter_subscribers;

drop policy if exists "admin lee la newsletter" on public.newsletter_subscribers;
create policy "admin lee la newsletter" on public.newsletter_subscribers
  for select to authenticated
  using (public.is_admin());

drop policy if exists "admin borra de la newsletter" on public.newsletter_subscribers;
create policy "admin borra de la newsletter" on public.newsletter_subscribers
  for delete to authenticated
  using (public.is_admin());

revoke all on public.newsletter_subscribers from anon, authenticated;
grant select, delete on public.newsletter_subscribers to authenticated;

-- ===== Fase 3 · pedidos: historial de estados, seguimiento, facturas y avisos en tiempo real =====

alter table public.orders add column if not exists tracking_number text not null default '';
alter table public.orders add column if not exists tracking_url text not null default '';
alter table public.orders add column if not exists tracking_carrier text not null default '';
alter table public.orders add column if not exists supplier_sent_at timestamptz;
alter table public.orders drop constraint if exists orders_tracking_len;
alter table public.orders add constraint orders_tracking_len check (
  char_length(tracking_number) <= 60 and char_length(tracking_url) <= 300 and char_length(tracking_carrier) <= 60
);

create table if not exists public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  actor text not null default '',
  from_status text,
  to_status text not null,
  note text not null default '',
  created_at timestamptz not null default now(),
  constraint order_events_note_len check (char_length(note) <= 300)
);
create index if not exists order_events_order_idx on public.order_events (order_id, created_at);

-- Historial: se rellena solo con cada alta o cambio de estado. Quien lo hace sale del JWT:
-- el correo del admin, «sistema» (service_role: Worker, cron) o «cliente» (anónimo).
-- El motivo lo pasa change_order_status con un ajuste local de la transacción.
create or replace function public.casa_lote_orders_log()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  claims jsonb := coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
  who text;
begin
  who := case claims ->> 'role'
    when 'authenticated' then coalesce(nullif(claims ->> 'email', ''), 'admin')
    when 'service_role' then 'sistema'
    else 'cliente'
  end;
  if tg_op = 'INSERT' then
    insert into public.order_events (order_id, actor, from_status, to_status)
      values (new.id, 'cliente', null, new.status);
  elsif new.status is distinct from old.status then
    insert into public.order_events (order_id, actor, from_status, to_status, note)
      values (new.id, who, old.status, new.status, left(coalesce(current_setting('casa_lote.note', true), ''), 300));
  end if;
  return new;
end;
$$;

drop trigger if exists casa_lote_orders_log on public.orders;
create trigger casa_lote_orders_log
  after insert or update of status on public.orders
  for each row execute function public.casa_lote_orders_log();

-- Pedidos anteriores a esta fase: una línea de «alta» para que la línea de tiempo no salga vacía.
insert into public.order_events (order_id, actor, from_status, to_status, created_at)
  select o.id, 'sistema', null, o.status, o.created_at
  from public.orders o
  where not exists (select 1 from public.order_events e where e.order_id = o.id);

-- Cambio de estado del panel (solo admin) con motivo. Cancelar y reembolsar lo exigen.
create or replace function public.change_order_status(p_order_id uuid, p_status text, p_note text default '')
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'No autorizado.';
  end if;
  if p_status in ('cancelado', 'reembolsado')
    and (select status from public.orders where id = p_order_id) is distinct from p_status
    and char_length(trim(coalesce(p_note, ''))) < 3 then
    raise exception 'Escribe el motivo (mínimo 3 caracteres).';
  end if;
  perform set_config('casa_lote.note', left(trim(coalesce(p_note, '')), 300), true);
  update public.orders set status = p_status where id = p_order_id;
  if not found then
    raise exception 'Ese pedido ya no está.';
  end if;
end;
$$;

-- Facturas: numeración correlativa por serie (F + año) sin huecos. El contador se bloquea
-- con `for update`, así que dos emisiones a la vez no repiten ni saltan número. Idempotente.
create table if not exists public.invoice_counters (
  series text primary key,
  last_number integer not null default 0
);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete restrict,
  series text not null,
  number integer not null,
  vat_bp integer not null,
  issued_at timestamptz not null default now(),
  constraint invoices_vat check (vat_bp between 0 and 5000),
  constraint invoices_unique_number unique (series, number)
);

create or replace function public.issue_invoice(p_order_id uuid, p_vat_bp integer default 2100)
returns public.invoices
language plpgsql
security definer
set search_path = public
as $$
declare
  o public.orders%rowtype;
  inv public.invoices%rowtype;
  yr text := 'F' || to_char(now() at time zone 'utc', 'YYYY');
  n integer;
begin
  if not public.is_admin() then
    raise exception 'No autorizado.';
  end if;
  select * into o from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Ese pedido ya no está.';
  end if;
  select * into inv from public.invoices where order_id = p_order_id;
  if found then
    return inv;
  end if;
  if o.status in ('cancelado', 'reembolsado') then
    raise exception 'Un pedido cancelado o reembolsado no se factura.';
  end if;
  if p_vat_bp is null or p_vat_bp < 0 or p_vat_bp > 5000 then
    raise exception 'El IVA no es válido.';
  end if;
  insert into public.invoice_counters (series, last_number) values (yr, 0) on conflict (series) do nothing;
  update public.invoice_counters set last_number = last_number + 1 where series = yr returning last_number into n;
  insert into public.invoices (order_id, series, number, vat_bp) values (p_order_id, yr, n, p_vat_bp)
    returning * into inv;
  return inv;
end;
$$;

alter table public.order_events enable row level security;
alter table public.invoice_counters enable row level security;
alter table public.invoices enable row level security;

drop policy if exists "admin lee el historial" on public.order_events;
create policy "admin lee el historial" on public.order_events
  for select to authenticated
  using (public.is_admin());

drop policy if exists "admin lee facturas" on public.invoices;
create policy "admin lee facturas" on public.invoices
  for select to authenticated
  using (public.is_admin());

revoke all on public.order_events from anon, authenticated;
revoke all on public.invoice_counters from anon, authenticated;
revoke all on public.invoices from anon, authenticated;
grant select on public.order_events to authenticated;
grant select on public.invoices to authenticated;

revoke all on function public.casa_lote_orders_log() from public, anon, authenticated;
revoke all on function public.change_order_status(uuid, text, text) from public, anon, authenticated;
revoke all on function public.issue_invoice(uuid, integer) from public, anon, authenticated;
grant execute on function public.change_order_status(uuid, text, text) to authenticated;
grant execute on function public.issue_invoice(uuid, integer) to authenticated;

-- Realtime: el admin recibe los pedidos nuevos (la RLS de `orders` ya limita quién los ve).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders'
    ) then
    alter publication supabase_realtime add table public.orders;
  end if;
end;
$$;


-- ---------------------------------------------------------------------------
-- Fase 3 · gestión del panel: piezas archivadas, tema, roles y auditoría.
-- Todo idempotente: se puede ejecutar de nuevo sin romper nada.
-- ---------------------------------------------------------------------------

-- Piezas archivadas (distinto de ocultas: `archived` las saca también del listado del panel) y tema de la tienda.
alter table public.products add column if not exists archived boolean not null default false;
alter table public.shop_settings add column if not exists theme jsonb;

-- Roles: super_admin puede cambiar roles; admin gestiona la tienda; customer es un cliente.
alter table public.profiles drop constraint if exists profiles_role;
alter table public.profiles add constraint profiles_role check (role in ('super_admin', 'admin', 'customer'));

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'super_admin')
  );
$$;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'super_admin'
  );
$$;

-- Instalaciones anteriores: el primer admin (el más antiguo) pasa a ser super_admin si aún no hay ninguno.
update public.profiles
set role = 'super_admin'
where id = (select id from public.profiles where role = 'admin' order by created_at, id limit 1)
  and not exists (select 1 from public.profiles where role = 'super_admin');

-- El primer admin reclamado es super_admin. Idempotente: si quien llama ya es super_admin, devuelve true
-- (así se puede repetir el paso del asistente tras un fallo a medias). Con otro admin ya creado, rechaza.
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

  if exists (select 1 from public.profiles where role in ('admin', 'super_admin')) then
    if exists (select 1 from public.profiles where id = auth.uid() and role = 'super_admin') then
      return true;
    end if;
    raise exception 'Ya existe un administrador en este proyecto.';
  end if;

  insert into public.profiles (id, role) values (auth.uid(), 'super_admin')
  on conflict (id) do update set role = 'super_admin';
  return true;
end;
$$;

-- Cambia el rol de un usuario. Solo un super_admin, y siempre tiene que quedar al menos uno.
create or replace function public.set_user_role(p_user_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Solo un super admin puede cambiar roles.';
  end if;
  if p_role is null or p_role not in ('super_admin', 'admin', 'customer') then
    raise exception 'Ese rol no existe.';
  end if;

  perform pg_advisory_xact_lock(hashtext('casa_lote_set_user_role'));

  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'Ese usuario no existe.';
  end if;
  if p_role <> 'super_admin'
     and exists (select 1 from public.profiles where id = p_user_id and role = 'super_admin')
     and not exists (select 1 from public.profiles where role = 'super_admin' and id <> p_user_id) then
    raise exception 'Tiene que quedar al menos un super admin.';
  end if;

  update public.profiles set role = p_role where id = p_user_id;
end;
$$;

-- Promueve (o degrada) por correo. El usuario tiene que haberse registrado antes (Supabase Auth o registro de cliente).
create or replace function public.set_user_role_by_email(p_email text, p_role text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_created timestamptz;
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Solo un super admin puede cambiar roles.';
  end if;
  select id into v_id from auth.users where lower(email) = lower(btrim(p_email)) limit 1;
  if v_id is null then
    raise exception 'No hay ningún usuario registrado con ese correo.';
  end if;
  insert into public.profiles (id, role) values (v_id, 'customer') on conflict (id) do nothing;
  perform public.set_user_role(v_id, p_role);
  select created_at into v_created from public.profiles where id = v_id;
  return jsonb_build_object('id', v_id, 'email', lower(btrim(p_email)), 'role', p_role, 'created_at', v_created);
end;
$$;

-- Perfiles con rol de administración, con su correo. Solo lo ve un admin.
create or replace function public.list_team()
returns table (id uuid, email text, role text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede ver el equipo.';
  end if;
  return query
    select p.id, u.email::text, p.role, p.created_at
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.role in ('super_admin', 'admin')
    order by (p.role = 'super_admin') desc, u.email;
end;
$$;

revoke all on function public.is_super_admin() from public, anon, authenticated;
revoke all on function public.set_user_role(uuid, text) from public, anon, authenticated;
revoke all on function public.set_user_role_by_email(text, text) from public, anon, authenticated;
revoke all on function public.list_team() from public, anon, authenticated;
grant execute on function public.is_super_admin() to authenticated;
grant execute on function public.set_user_role(uuid, text) to authenticated;
grant execute on function public.set_user_role_by_email(text, text) to authenticated;
grant execute on function public.list_team() to authenticated;

-- Auditoría: quién cambió qué. La rellenan triggers (security definer); nadie escribe a mano.
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid,
  actor text not null default 'sistema',
  action text not null,
  entity text not null,
  entity_id text not null,
  label text not null default '',
  diff jsonb not null default '{}'::jsonb,
  constraint audit_log_action check (action in ('create', 'update', 'delete')),
  constraint audit_log_entity check (entity in ('product', 'supplier', 'coupon', 'settings', 'profile'))
);
create index if not exists audit_log_at_idx on public.audit_log (at desc);
create index if not exists audit_log_entity_idx on public.audit_log (entity, at desc);

alter table public.audit_log enable row level security;

drop policy if exists "admin lee la auditoria" on public.audit_log;
create policy "admin lee la auditoria" on public.audit_log
  for select to authenticated
  using (public.is_admin());

revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;

-- Argumentos del trigger: entidad y columna que hace de nombre legible.
-- El diff es un resumen: campo -> [antes, después] en cambios, campo -> valor en altas y bajas (máx. 12 campos, 80 caracteres).
create or replace function public.casa_lote_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entity text := tg_argv[0];
  v_label_col text := tg_argv[1];
  v_old jsonb;
  v_new jsonb;
  v_row jsonb;
  v_diff jsonb := '{}'::jsonb;
  v_key text;
  v_keys text[];
  v_action text;
  v_actor text;
  v_label text;
  v_count integer := 0;
  v_ignore text[] := array['id', 'created_at', 'updated_at', 'description', 'images', 'image_url'];
begin
  -- Las cargas masivas (apply_stock_changes) dejan un solo apunte resumen en vez de uno por pieza.
  if coalesce(current_setting('casa_lote.skip_audit', true), '') = 'on' then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    v_action := 'create'; v_new := to_jsonb(new); v_row := v_new;
  elsif tg_op = 'UPDATE' then
    v_action := 'update'; v_old := to_jsonb(old); v_new := to_jsonb(new); v_row := v_new;
  else
    v_action := 'delete'; v_old := to_jsonb(old); v_row := v_old;
  end if;

  select array_agg(k) into v_keys from jsonb_object_keys(v_row) as k;
  if v_entity = 'profile' then
    v_keys := array['role'];
  end if;

  foreach v_key in array coalesce(v_keys, array[]::text[]) loop
    continue when v_key = any(v_ignore);
    exit when v_count >= 12;
    if tg_op = 'UPDATE' then
      continue when (v_old -> v_key) is not distinct from (v_new -> v_key);
      v_diff := v_diff || jsonb_build_object(
        v_key, jsonb_build_array(left(coalesce(v_old ->> v_key, '—'), 80), left(coalesce(v_new ->> v_key, '—'), 80))
      );
    else
      v_diff := v_diff || jsonb_build_object(v_key, left(coalesce(v_row ->> v_key, '—'), 80));
    end if;
    v_count := v_count + 1;
  end loop;

  if tg_op = 'UPDATE' and v_diff = '{}'::jsonb then
    return new;
  end if;

  select email into v_actor from auth.users where id = auth.uid();
  if v_entity = 'profile' then
    select email into v_label from auth.users where id = (v_row ->> 'id')::uuid;
  elsif v_entity = 'settings' then
    v_label := 'Ajustes de la tienda';
  else
    v_label := v_row ->> v_label_col;
  end if;

  insert into public.audit_log (actor_id, actor, action, entity, entity_id, label, diff)
  values (auth.uid(), coalesce(v_actor, 'sistema'), v_action, v_entity, coalesce(v_row ->> 'id', ''), coalesce(v_label, ''), v_diff);

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.casa_lote_audit() from public, anon, authenticated;

drop trigger if exists casa_lote_audit_products on public.products;
create trigger casa_lote_audit_products
  after insert or update or delete on public.products
  for each row execute function public.casa_lote_audit('product', 'name');

drop trigger if exists casa_lote_audit_suppliers on public.suppliers;
create trigger casa_lote_audit_suppliers
  after insert or update or delete on public.suppliers
  for each row execute function public.casa_lote_audit('supplier', 'name');

drop trigger if exists casa_lote_audit_coupons on public.coupons;
create trigger casa_lote_audit_coupons
  after insert or update or delete on public.coupons
  for each row execute function public.casa_lote_audit('coupon', 'code');

drop trigger if exists casa_lote_audit_settings on public.shop_settings;
create trigger casa_lote_audit_settings
  after insert or update on public.shop_settings
  for each row execute function public.casa_lote_audit('settings', 'currency');

-- Solo cambios de rol (no cada alta de cliente).
drop trigger if exists casa_lote_audit_profiles_insert on public.profiles;
create trigger casa_lote_audit_profiles_insert
  after insert on public.profiles
  for each row when (new.role <> 'customer')
  execute function public.casa_lote_audit('profile', 'id');

drop trigger if exists casa_lote_audit_profiles_update on public.profiles;
create trigger casa_lote_audit_profiles_update
  after update on public.profiles
  for each row when (old.role is distinct from new.role)
  execute function public.casa_lote_audit('profile', 'id');

-- Alta pendiente (o reenvío si sigue sin confirmar). Devuelve el estado y el token para el enlace del correo.
create or replace function public.newsletter_subscribe(p_email text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.newsletter_subscribers%rowtype;
  e text := lower(trim(p_email));
begin
  select * into s from public.newsletter_subscribers where email = e for update;
  if not found then
    insert into public.newsletter_subscribers (email) values (e) returning * into s;
  elsif s.confirmed_at is null then
    update public.newsletter_subscribers set consent_at = now() where id = s.id returning * into s;
  end if;
  return jsonb_build_object('status', case when s.confirmed_at is null then 'pending' else 'confirmed' end, 'token', s.token);
end;
$$;

-- Confirma el alta con el token del correo. Devuelve false si el token no existe.
create or replace function public.newsletter_confirm(p_token text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.newsletter_subscribers set confirmed_at = coalesce(confirmed_at, now()) where token = p_token;
  return found;
end;
$$;

-- Baja con el token del correo: borra al suscriptor (se puede volver a apuntar después).
create or replace function public.newsletter_unsubscribe(p_token text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.newsletter_subscribers where token = p_token;
  return found;
end;
$$;

revoke all on function public.newsletter_subscribe(text) from public, anon, authenticated;
revoke all on function public.newsletter_confirm(text) from public, anon, authenticated;
revoke all on function public.newsletter_unsubscribe(text) from public, anon, authenticated;
grant execute on function public.newsletter_subscribe(text) to service_role;
grant execute on function public.newsletter_confirm(text) to service_role;
grant execute on function public.newsletter_unsubscribe(text) to service_role;

-- ---------------------------------------------------------------------------
-- Cuentas de cliente (opcionales: la compra como invitado sigue disponible).
-- Supabase Auth crea el usuario y el trigger casa_lote_handle_new_user le da el rol 'customer'.
-- ---------------------------------------------------------------------------

-- Pedido de un usuario con sesión: lo rellena place_order con auth.uid(); null si compró como invitado.
alter table public.orders add column if not exists customer_id uuid references auth.users (id) on delete set null;
create index if not exists orders_customer_id_idx on public.orders (customer_id) where customer_id is not null;

-- Direcciones guardadas: cada usuario solo ve y toca las suyas.
create table if not exists public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  label text not null default 'Casa',
  full_name text not null,
  phone text not null default '',
  address_line text not null,
  city text not null,
  postal_code text not null,
  country text not null default 'España',
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  constraint customer_addresses_label_len check (char_length(label) between 1 and 30),
  constraint customer_addresses_name_len check (char_length(full_name) between 2 and 80),
  constraint customer_addresses_phone_len check (char_length(phone) <= 30),
  constraint customer_addresses_address_len check (char_length(address_line) between 4 and 160),
  constraint customer_addresses_city_len check (char_length(city) between 2 and 80),
  constraint customer_addresses_postal_len check (char_length(postal_code) between 3 and 12),
  constraint customer_addresses_country_len check (char_length(country) between 2 and 40)
);
create index if not exists customer_addresses_user_idx on public.customer_addresses (user_id);
-- Una sola dirección predeterminada por usuario.
create unique index if not exists customer_addresses_default_key on public.customer_addresses (user_id) where is_default;

alter table public.customer_addresses enable row level security;

drop policy if exists "cliente lee sus direcciones" on public.customer_addresses;
create policy "cliente lee sus direcciones" on public.customer_addresses
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "cliente crea sus direcciones" on public.customer_addresses;
create policy "cliente crea sus direcciones" on public.customer_addresses
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "cliente edita sus direcciones" on public.customer_addresses;
create policy "cliente edita sus direcciones" on public.customer_addresses
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "cliente borra sus direcciones" on public.customer_addresses;
create policy "cliente borra sus direcciones" on public.customer_addresses
  for delete to authenticated using (user_id = auth.uid());

revoke all on public.customer_addresses from anon, authenticated;
grant select, insert, update, delete on public.customer_addresses to authenticated;

-- Historial de pedidos del cliente. No se da acceso directo a `orders` a los clientes: esa tabla tiene
-- cost_cents y supplier_ref (margen y proveedor), que no deben salir. Esta función devuelve solo los suyos
-- (customer_id = auth.uid()) y solo las columnas que puede ver el cliente.
create or replace function public.my_orders()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'number', o.number,
    'status', o.status,
    'created_at', o.created_at,
    'payment_method', o.payment_method,
    'shipping_method', o.shipping_method,
    'city', o.city,
    'subtotal_cents', o.subtotal_cents,
    'discount_cents', o.discount_cents,
    'shipping_cents', o.shipping_cents,
    'total_cents', o.total_cents,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', i.name, 'variant_label', i.variant_label, 'qty', i.qty, 'unit_price_cents', i.unit_price_cents
      ) order by i.name)
      from public.order_items i where i.order_id = o.id
    ), '[]'::jsonb),
    'return_request', (
      select jsonb_build_object('reason', r.reason, 'status', r.status, 'note', r.note, 'created_at', r.created_at)
      from public.order_returns r where r.order_id = o.id
    )
  ) order by o.created_at desc), '[]'::jsonb)
  from public.orders o
  where o.customer_id is not null and o.customer_id = auth.uid();
$$;

-- Vincula a la cuenta los pedidos anteriores hechos como invitado con el mismo correo, pero solo si el
-- correo de la cuenta está verificado (si no, cualquiera se registraría con un correo ajeno y vería sus pedidos).
create or replace function public.link_my_orders()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  account auth.users%rowtype;
  linked integer;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  select * into account from auth.users where id = auth.uid();
  if not found or account.email is null or account.email_confirmed_at is null then
    return 0;
  end if;
  update public.orders set customer_id = account.id
    where customer_id is null and lower(customer_email) = lower(account.email);
  get diagnostics linked = row_count;
  return linked;
end;
$$;

revoke all on function public.my_orders() from public, anon, authenticated;
revoke all on function public.link_my_orders() from public, anon, authenticated;
grant execute on function public.my_orders() to authenticated;
grant execute on function public.link_my_orders() to authenticated;

-- ---------------------------------------------------------------------------
-- Fase 5 · escala: portal de proveedor, sincronización de stock, registro de facturación
-- (Veri*factu, solo la parte local) y "se compran juntos". Todo idempotente.

-- ===== Portal de proveedor =====
-- Un proveedor entra con su cuenta de Supabase Auth (rol `supplier`) vinculada a UN proveedor.
-- No tiene permisos sobre ninguna tabla: todo pasa por funciones security definer que filtran
-- por `current_supplier_id()`, así que nunca ve piezas, pedidos ni precios de venta de otros.
alter table public.profiles add column if not exists supplier_id uuid references public.suppliers (id) on delete set null;
alter table public.profiles drop constraint if exists profiles_role;
alter table public.profiles add constraint profiles_role check (role in ('super_admin', 'admin', 'supplier', 'customer'));

create or replace function public.current_supplier_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select supplier_id from public.profiles where id = auth.uid() and role = 'supplier';
$$;

-- El admin vincula una cuenta ya registrada (por correo) con un proveedor. Nunca cambia a un admin.
create or replace function public.link_supplier_account(p_email text, p_supplier_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_role text;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Solo un administrador puede vincular cuentas de proveedor.';
  end if;
  if not exists (select 1 from public.suppliers where id = p_supplier_id) then
    raise exception 'Ese proveedor no existe.';
  end if;
  select id into v_id from auth.users where lower(email) = lower(btrim(p_email)) limit 1;
  if v_id is null then
    raise exception 'No hay ningún usuario registrado con ese correo.';
  end if;
  insert into public.profiles (id, role) values (v_id, 'customer') on conflict (id) do nothing;
  select role into v_role from public.profiles where id = v_id;
  if v_role in ('admin', 'super_admin') then
    raise exception 'Esa cuenta es de administración: usa otra para el proveedor.';
  end if;
  update public.profiles set role = 'supplier', supplier_id = p_supplier_id where id = v_id;
  return jsonb_build_object('id', v_id, 'email', lower(btrim(p_email)), 'supplier_id', p_supplier_id);
end;
$$;

create or replace function public.unlink_supplier_account(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Solo un administrador puede desvincular cuentas de proveedor.';
  end if;
  update public.profiles set role = 'customer', supplier_id = null where id = p_user_id and role = 'supplier';
end;
$$;

create or replace function public.list_supplier_accounts(p_supplier_id uuid)
returns table (id uuid, email text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede ver las cuentas de proveedor.';
  end if;
  return query
    select p.id, u.email::text, p.created_at
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.role = 'supplier' and p.supplier_id = p_supplier_id
    order by u.email;
end;
$$;

-- Quién es el proveedor de la sesión (nombre y plazo por defecto). Null si la cuenta no es de proveedor.
create or replace function public.supplier_portal_session()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_id uuid := public.current_supplier_id();
  v_name text;
begin
  if v_id is null then
    return null;
  end if;
  select name into v_name from public.suppliers where id = v_id;
  return jsonb_build_object('supplier_id', v_id, 'name', coalesce(v_name, ''));
end;
$$;

-- Piezas y variantes del proveedor. Sin precio de venta.
create or replace function public.supplier_portal_items()
returns table (
  kind text, id uuid, product_id uuid, product_name text, label text,
  sku text, stock integer, cost_cents integer, lead_days integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_id uuid := public.current_supplier_id();
begin
  if v_id is null then
    raise exception 'Esta cuenta no es de proveedor.';
  end if;
  return query
    select 'product'::text, p.id, p.id, p.name, ''::text, p.supplier_sku, p.stock, p.cost_cents, p.lead_days
    from public.products p
    where p.supplier_id = v_id and not p.archived
      and not exists (select 1 from public.product_variants v where v.product_id = p.id)
    union all
    select 'variant'::text, v.id, p.id, p.name, btrim(v.size || ' · ' || v.color, ' ·'), v.supplier_sku, v.stock, v.cost_cents, p.lead_days
    from public.product_variants v
    join public.products p on p.id = v.product_id
    where p.supplier_id = v_id and not p.archived
    order by 4, 5;
end;
$$;

-- Actualiza stock, coste y plazo de UNA pieza o variante del proveedor de la sesión.
-- No toca precios de venta. El trigger de auditoría deja constancia con el correo del proveedor.
-- En una variante, el plazo es el de la pieza (lo comparten todas sus variantes).
create or replace function public.supplier_update_stock(
  p_kind text, p_id uuid, p_stock integer, p_cost_cents integer, p_lead_days integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_supplier uuid := public.current_supplier_id();
  v_product uuid;
begin
  if v_supplier is null then
    raise exception 'Esta cuenta no es de proveedor.';
  end if;
  if p_stock is null or p_stock < 0 or p_stock > 100000 then
    raise exception 'El stock tiene que estar entre 0 y 100000.';
  end if;
  if p_cost_cents is null or p_cost_cents < 0 or p_cost_cents > 10000000 then
    raise exception 'El coste no es válido.';
  end if;
  if p_lead_days is null or p_lead_days < 1 or p_lead_days > 90 then
    raise exception 'El plazo tiene que estar entre 1 y 90 días.';
  end if;

  if p_kind = 'product' then
    update public.products
    set stock = p_stock, cost_cents = p_cost_cents, lead_days = p_lead_days
    where id = p_id and supplier_id = v_supplier and not archived
      and not exists (select 1 from public.product_variants v where v.product_id = products.id);
    if not found then
      raise exception 'Esa pieza no es tuya o tiene variantes.';
    end if;
  elsif p_kind = 'variant' then
    select p.id into v_product
    from public.product_variants v join public.products p on p.id = v.product_id
    where v.id = p_id and p.supplier_id = v_supplier and not p.archived;
    if v_product is null then
      raise exception 'Esa variante no es tuya.';
    end if;
    update public.product_variants set stock = p_stock, cost_cents = p_cost_cents where id = p_id;
    update public.products set lead_days = p_lead_days where id = v_product;
  else
    raise exception 'Tipo no válido.';
  end if;
end;
$$;

-- Pedidos con piezas del proveedor, ya pagados y sin cancelar. Solo sus líneas y sin importes:
-- lo necesario para preparar y enviar (destinatario, dirección, referencia y cantidad).
create or replace function public.supplier_portal_orders()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_id uuid := public.current_supplier_id();
begin
  if v_id is null then
    raise exception 'Esta cuenta no es de proveedor.';
  end if;
  return coalesce((
    select jsonb_agg(row_json order by created desc)
    from (
      select
        o.created_at as created,
        jsonb_build_object(
          'id', o.id, 'number', o.number, 'status', o.status, 'created_at', o.created_at,
          'customer_name', o.customer_name, 'address_line', o.address_line, 'city', o.city,
          'postal_code', o.postal_code, 'country', o.country, 'notes', o.notes,
          'items', (
            select jsonb_agg(jsonb_build_object(
              'id', i.id, 'name', i.name, 'variant_label', i.variant_label, 'sku', i.supplier_sku, 'qty', i.qty
            ) order by i.name)
            from public.order_items i where i.order_id = o.id and i.supplier_id = v_id
          )
        ) as row_json
      from public.orders o
      where o.status in ('pagado', 'al_proveedor', 'en_transito', 'entregado', 'devolucion')
        and exists (select 1 from public.order_items i where i.order_id = o.id and i.supplier_id = v_id)
      order by o.created_at desc
      limit 200
    ) t
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.current_supplier_id() from public, anon, authenticated;
revoke all on function public.link_supplier_account(text, uuid) from public, anon, authenticated;
revoke all on function public.unlink_supplier_account(uuid) from public, anon, authenticated;
revoke all on function public.list_supplier_accounts(uuid) from public, anon, authenticated;
revoke all on function public.supplier_portal_session() from public, anon, authenticated;
revoke all on function public.supplier_portal_items() from public, anon, authenticated;
revoke all on function public.supplier_update_stock(text, uuid, integer, integer, integer) from public, anon, authenticated;
revoke all on function public.supplier_portal_orders() from public, anon, authenticated;
grant execute on function public.link_supplier_account(text, uuid) to authenticated;
grant execute on function public.unlink_supplier_account(uuid) to authenticated;
grant execute on function public.list_supplier_accounts(uuid) to authenticated;
grant execute on function public.supplier_portal_session() to authenticated;
grant execute on function public.supplier_portal_items() to authenticated;
grant execute on function public.supplier_update_stock(text, uuid, integer, integer, integer) to authenticated;
grant execute on function public.supplier_portal_orders() to authenticated;

-- ===== Sincronización de stock con proveedores =====
-- Feed CSV (sku;stock;coste) por proveedor. La URL puede llevar credenciales: solo la ve el admin.
-- El cron del Worker la lee con la service role (RLS no se aplica) y aplica con apply_stock_changes().
create table if not exists public.supplier_feeds (
  supplier_id uuid primary key references public.suppliers (id) on delete cascade,
  url text not null,
  enabled boolean not null default true,
  last_run_at timestamptz,
  last_status text not null default '',
  last_changes integer not null default 0,
  constraint supplier_feeds_url check (url ~ '^https://' and char_length(url) <= 500)
);
alter table public.supplier_feeds enable row level security;

drop policy if exists "admin feeds de proveedor" on public.supplier_feeds;
create policy "admin feeds de proveedor" on public.supplier_feeds
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

revoke all on public.supplier_feeds from anon, authenticated;
grant select, insert, update, delete on public.supplier_feeds to authenticated;

alter table public.audit_log drop constraint if exists audit_log_entity;
alter table public.audit_log add constraint audit_log_entity
  check (entity in ('product', 'supplier', 'coupon', 'settings', 'profile', 'stock_sync'));

-- Aplica cambios de stock/coste ya validados y calculados (vista previa del panel o feed del Worker).
-- p_changes: [{"kind":"product"|"variant","id":"…","stock":12,"cost_cents":950}, …] (stock y coste opcionales).
-- Solo toca filas del proveedor indicado. Deja UN apunte en audit_log con el origen y el recuento.
-- La pueden ejecutar un admin o la service role (Worker); un proveedor usa supplier_update_stock.
create or replace function public.apply_stock_changes(p_supplier_id uuid, p_changes jsonb, p_source text default 'manual')
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text := coalesce(auth.role(), '');
  v_item jsonb;
  v_count integer := 0;
  v_stock integer;
  v_cost integer;
  v_name text;
  v_actor text;
  v_hit integer;
begin
  if v_role <> 'service_role' and not public.is_admin() then
    raise exception 'No autorizado.';
  end if;
  select name into v_name from public.suppliers where id = p_supplier_id;
  if v_name is null then
    raise exception 'Ese proveedor no existe.';
  end if;
  if jsonb_typeof(p_changes) <> 'array' or jsonb_array_length(p_changes) > 5000 then
    raise exception 'La lista de cambios no es válida (máximo 5000).';
  end if;
  if p_source not in ('manual', 'feed') then
    raise exception 'Origen no válido.';
  end if;

  perform set_config('casa_lote.skip_audit', 'on', true);
  for v_item in select * from jsonb_array_elements(p_changes) loop
    v_stock := nullif(v_item ->> 'stock', '')::integer;
    v_cost := nullif(v_item ->> 'cost_cents', '')::integer;
    if (v_stock is not null and (v_stock < 0 or v_stock > 100000)) or (v_cost is not null and (v_cost < 0 or v_cost > 10000000)) then
      raise exception 'Hay valores fuera de rango.';
    end if;
    if v_stock is null and v_cost is null then
      continue;
    end if;
    if v_item ->> 'kind' = 'product' then
      update public.products
      set stock = coalesce(v_stock, stock), cost_cents = coalesce(v_cost, cost_cents)
      where id = (v_item ->> 'id')::uuid and supplier_id = p_supplier_id;
    elsif v_item ->> 'kind' = 'variant' then
      update public.product_variants v
      set stock = coalesce(v_stock, v.stock), cost_cents = coalesce(v_cost, v.cost_cents)
      from public.products p
      where v.id = (v_item ->> 'id')::uuid and p.id = v.product_id and p.supplier_id = p_supplier_id;
    else
      continue;
    end if;
    get diagnostics v_hit = row_count;
    v_count := v_count + v_hit;
  end loop;
  perform set_config('casa_lote.skip_audit', 'off', true);

  select email into v_actor from auth.users where id = auth.uid();
  insert into public.audit_log (actor_id, actor, action, entity, entity_id, label, diff)
  values (
    auth.uid(), coalesce(v_actor, 'sistema'), 'update', 'stock_sync', p_supplier_id::text,
    left(v_name || ' (' || p_source || ')', 80),
    jsonb_build_object('cambios', left(v_count::text, 80), 'origen', p_source)
  );
  return v_count;
end;
$$;

revoke all on function public.apply_stock_changes(uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.apply_stock_changes(uuid, jsonb, text) to authenticated, service_role;

-- ===== Registro de facturación (Veri*factu, solo la parte local) =====
-- Una fila por factura emitida con la huella SHA-256 encadenada con la del registro anterior.
-- NO es un sistema homologado ni se envía a la AEAT: ver docs/verifactu.md.
-- Es inmutable: sin política de escritura para nadie, sin permisos de escritura para
-- authenticated y un trigger que rechaza update, delete y truncate incluso al dueño de la tabla.
-- La cadena de texto de la huella se construye aquí igual que en src/domain/invoice/verifactu.ts.
create table if not exists public.invoice_records (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null unique references public.invoices (id) on delete restrict,
  seq bigint not null unique,
  issuer_tax_id text not null default '',
  invoice_number text not null,
  issue_date text not null,
  invoice_type text not null default 'F2',
  vat_total_cents integer not null,
  gross_total_cents integer not null,
  previous_hash text not null default '',
  generated_at text not null,
  hash text not null unique,
  created_at timestamptz not null default now()
);
alter table public.invoice_records enable row level security;

drop policy if exists "admin lee registros de facturacion" on public.invoice_records;
create policy "admin lee registros de facturacion" on public.invoice_records
  for select to authenticated
  using (public.is_admin());

revoke all on public.invoice_records from anon, authenticated;
grant select on public.invoice_records to authenticated;

create or replace function public.casa_lote_records_immutable()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Los registros de facturación no se pueden modificar ni borrar.';
end;
$$;

drop trigger if exists casa_lote_invoice_records_immutable on public.invoice_records;
create trigger casa_lote_invoice_records_immutable
  before update or delete on public.invoice_records
  for each row execute function public.casa_lote_records_immutable();

drop trigger if exists casa_lote_invoice_records_no_truncate on public.invoice_records;
create trigger casa_lote_invoice_records_no_truncate
  before truncate on public.invoice_records
  for each statement execute function public.casa_lote_records_immutable();

-- Sustituye a issue_invoice(uuid, integer): misma numeración sin huecos y, además, sella el registro.
drop function if exists public.issue_invoice(uuid, integer);
create or replace function public.issue_invoice(p_order_id uuid, p_vat_bp integer default 2100, p_issuer_nif text default null)
returns public.invoices
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  o public.orders%rowtype;
  inv public.invoices%rowtype;
  yr text := 'F' || to_char(now() at time zone 'utc', 'YYYY');
  n integer;
  v_nif text := left(btrim(coalesce(p_issuer_nif, '')), 20);
  v_vat integer;
  v_prev text;
  v_seq bigint;
  v_local timestamp;
  v_offset interval;
  v_generated text;
  v_number text;
  v_date text;
  v_payload text;
begin
  if not public.is_admin() then
    raise exception 'No autorizado.';
  end if;
  select * into o from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Ese pedido ya no está.';
  end if;
  select * into inv from public.invoices where order_id = p_order_id;
  if found then
    return inv;
  end if;
  if o.status in ('cancelado', 'reembolsado') then
    raise exception 'Un pedido cancelado o reembolsado no se factura.';
  end if;
  if p_vat_bp is null or p_vat_bp < 0 or p_vat_bp > 5000 then
    raise exception 'El IVA no es válido.';
  end if;
  insert into public.invoice_counters (series, last_number) values (yr, 0) on conflict (series) do nothing;
  update public.invoice_counters set last_number = last_number + 1 where series = yr returning last_number into n;
  insert into public.invoices (order_id, series, number, vat_bp) values (p_order_id, yr, n, p_vat_bp)
    returning * into inv;

  -- Registro de facturación encadenado (un solo escritor a la vez).
  perform pg_advisory_xact_lock(hashtext('casa_lote_invoice_records'));
  select hash, seq into v_prev, v_seq from public.invoice_records order by seq desc limit 1;
  v_prev := coalesce(v_prev, '');
  v_seq := coalesce(v_seq, 0) + 1;

  select coalesce(sum(g - round(g * 10000.0 / (10000 + inv.vat_bp))), 0)::integer into v_vat
  from (
    select (unit_price_cents * qty) as g from public.order_items where order_id = o.id
    union all select -o.discount_cents
    union all select o.shipping_cents
  ) lines;

  v_local := inv.issued_at at time zone 'Europe/Madrid';
  v_offset := v_local - (inv.issued_at at time zone 'UTC');
  v_generated := to_char(v_local, 'YYYY-MM-DD"T"HH24:MI:SS')
    || case when v_offset < interval '0' then '-' else '+' end
    || to_char(abs(extract(hour from v_offset)), 'FM00') || ':' || to_char(abs(extract(minute from v_offset)), 'FM00');
  v_date := to_char(v_local, 'DD-MM-YYYY');
  v_number := inv.series || '-' || lpad(inv.number::text, 4, '0');

  -- VERIFICAR con la especificación oficial: campos, orden y formatos (ver docs/verifactu.md).
  v_payload := 'IDEmisorFactura=' || v_nif
    || '&NumSerieFactura=' || v_number
    || '&FechaExpedicionFactura=' || v_date
    || '&TipoFactura=F2'
    || '&CuotaTotal=' || to_char(v_vat / 100.0, 'FM9999999990.00')
    || '&ImporteTotal=' || to_char(o.total_cents / 100.0, 'FM9999999990.00')
    || '&Huella=' || v_prev
    || '&FechaHoraHusoGenRegistro=' || v_generated;

  insert into public.invoice_records (
    invoice_id, seq, issuer_tax_id, invoice_number, issue_date, invoice_type,
    vat_total_cents, gross_total_cents, previous_hash, generated_at, hash
  ) values (
    inv.id, v_seq, v_nif, v_number, v_date, 'F2',
    v_vat, o.total_cents, v_prev, v_generated,
    upper(encode(digest(convert_to(v_payload, 'UTF8'), 'sha256'), 'hex'))
  );
  return inv;
end;
$$;

revoke all on function public.issue_invoice(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.issue_invoice(uuid, integer, text) to authenticated;

-- ===== "Se compran juntos" =====
-- Devuelve solo ids de piezas activas y cuántos pedidos las comparten con la pieza dada:
-- un agregado sin datos de clientes, apto para anónimos. Pedidos cancelados o reembolsados no cuentan.
create or replace function public.bought_together(p_product_id uuid, p_limit integer default 4)
returns table (product_id uuid, together integer)
language sql
stable
security definer
set search_path = public
as $$
  select b.product_id, count(distinct b.order_id)::integer as together
  from public.order_items a
  join public.order_items b on b.order_id = a.order_id and b.product_id <> a.product_id
  join public.orders o on o.id = a.order_id and o.status not in ('cancelado', 'reembolsado')
  join public.products p on p.id = b.product_id and p.active and not p.archived
  where a.product_id = p_product_id
  group by b.product_id
  order by together desc, b.product_id
  limit least(greatest(coalesce(p_limit, 4), 1), 12);
$$;

revoke all on function public.bought_together(uuid, integer) from public, anon, authenticated;
grant execute on function public.bought_together(uuid, integer) to anon, authenticated;
