-- 005_security_and_order_integrity.sql
-- Hardens RBAC (staff_profiles), strict least-privilege RLS policies on all tables,
-- concurrency unique indexes, SECURITY INVOKER save_floor_layout, customer-safe
-- non-PII RPCs, and server-side validated place_table_order.

-- 1. Staff RBAC profiles table
create table if not exists public.staff_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  role text not null check (role in ('manager', 'owner')),
  created_at timestamptz not null default now()
);

alter table public.staff_profiles enable row level security;

drop policy if exists "staff_read_own_profile" on public.staff_profiles;
create policy "staff_read_own_profile"
  on public.staff_profiles for select
  to authenticated
  using (auth.uid() = user_id);

-- 2. Concurrency & uniqueness guards
create unique index if not exists idx_table_sessions_one_active_per_table
  on public.table_sessions (table_number) where status = 'in';

create unique index if not exists idx_orders_session_order_no
  on public.orders (session_id, table_order_number) where session_id is not null;

-- 3. Drop legacy permissive allow_all_* policies on all 8 tables
drop policy if exists "allow_all_restaurant_settings" on public.restaurant_settings;
drop policy if exists "allow_all_restaurant_tables" on public.restaurant_tables;
drop policy if exists "allow_all_menu_categories" on public.menu_categories;
drop policy if exists "allow_all_menu_items" on public.menu_items;
drop policy if exists "allow_all_table_sessions" on public.table_sessions;
drop policy if exists "allow_all_orders" on public.orders;
drop policy if exists "allow_all_order_items" on public.order_items;
drop policy if exists "allow_all_loyalty_members" on public.loyalty_members;

-- Also drop any prior hardened policy names for idempotency
drop policy if exists "settings_public_read" on public.restaurant_settings;
drop policy if exists "settings_owner_write" on public.restaurant_settings;
drop policy if exists "tables_anon_read_active" on public.restaurant_tables;
drop policy if exists "tables_staff_all" on public.restaurant_tables;
drop policy if exists "categories_anon_read_active" on public.menu_categories;
drop policy if exists "categories_staff_all" on public.menu_categories;
drop policy if exists "menu_items_public_read" on public.menu_items;
drop policy if exists "menu_items_staff_insert" on public.menu_items;
drop policy if exists "menu_items_staff_update" on public.menu_items;
drop policy if exists "menu_items_staff_delete" on public.menu_items;
drop policy if exists "sessions_staff_select" on public.table_sessions;
drop policy if exists "sessions_staff_insert" on public.table_sessions;
drop policy if exists "sessions_staff_update" on public.table_sessions;
drop policy if exists "orders_staff_select" on public.orders;
drop policy if exists "orders_staff_insert" on public.orders;
drop policy if exists "orders_staff_update" on public.orders;
drop policy if exists "order_items_staff_select" on public.order_items;
drop policy if exists "order_items_staff_insert" on public.order_items;
drop policy if exists "loyalty_staff_select" on public.loyalty_members;

-- 4. Strict least-privilege RLS policies
-- restaurant_settings: public read; Owner-only write
create policy "settings_public_read"
  on public.restaurant_settings for select
  to anon, authenticated
  using (true);

create policy "settings_owner_write"
  on public.restaurant_settings for all
  to authenticated
  using (exists (
    select 1 from public.staff_profiles sp
    where sp.user_id = auth.uid() and sp.role = 'owner'
  ))
  with check (exists (
    select 1 from public.staff_profiles sp
    where sp.user_id = auth.uid() and sp.role = 'owner'
  ));

-- restaurant_tables: anon reads active only; Manager & Owner full access
create policy "tables_anon_read_active"
  on public.restaurant_tables for select
  to anon
  using (is_active = true);

create policy "tables_staff_all"
  on public.restaurant_tables for all
  to authenticated
  using (exists (
    select 1 from public.staff_profiles sp
    where sp.user_id = auth.uid() and sp.role in ('manager', 'owner')
  ))
  with check (exists (
    select 1 from public.staff_profiles sp
    where sp.user_id = auth.uid() and sp.role in ('manager', 'owner')
  ));

-- menu_categories: anon reads active only; Manager & Owner full access
create policy "categories_anon_read_active"
  on public.menu_categories for select
  to anon
  using (is_active = true);

create policy "categories_staff_all"
  on public.menu_categories for all
  to authenticated
  using (exists (
    select 1 from public.staff_profiles sp
    where sp.user_id = auth.uid() and sp.role in ('manager', 'owner')
  ))
  with check (exists (
    select 1 from public.staff_profiles sp
    where sp.user_id = auth.uid() and sp.role in ('manager', 'owner')
  ));

-- menu_items: public read; Manager & Owner insert/update/delete
create policy "menu_items_public_read"
  on public.menu_items for select
  to anon, authenticated
  using (true);

create policy "menu_items_staff_insert"
  on public.menu_items for insert
  to authenticated
  with check (exists (
    select 1 from public.staff_profiles sp
    where sp.user_id = auth.uid() and sp.role in ('manager', 'owner')
  ));

create policy "menu_items_staff_update"
  on public.menu_items for update
  to authenticated
  using (exists (
    select 1 from public.staff_profiles sp
    where sp.user_id = auth.uid() and sp.role in ('manager', 'owner')
  ))
  with check (exists (
    select 1 from public.staff_profiles sp
    where sp.user_id = auth.uid() and sp.role in ('manager', 'owner')
  ));

create policy "menu_items_staff_delete"
  on public.menu_items for delete
  to authenticated
  using (exists (
    select 1 from public.staff_profiles sp
    where sp.user_id = auth.uid() and sp.role in ('manager', 'owner')
  ));

-- table_sessions: ZERO anon policies; Manager & Owner SELECT/INSERT/UPDATE (no DELETE)
create policy "sessions_staff_select"
  on public.table_sessions for select
  to authenticated
  using (exists (
    select 1 from public.staff_profiles sp
    where sp.user_id = auth.uid() and sp.role in ('manager', 'owner')
  ));

create policy "sessions_staff_insert"
  on public.table_sessions for insert
  to authenticated
  with check (exists (
    select 1 from public.staff_profiles sp
    where sp.user_id = auth.uid() and sp.role in ('manager', 'owner')
  ));

create policy "sessions_staff_update"
  on public.table_sessions for update
  to authenticated
  using (exists (
    select 1 from public.staff_profiles sp
    where sp.user_id = auth.uid() and sp.role in ('manager', 'owner')
  ))
  with check (exists (
    select 1 from public.staff_profiles sp
    where sp.user_id = auth.uid() and sp.role in ('manager', 'owner')
  ));

-- orders: ZERO anon policies; Manager & Owner SELECT/INSERT/UPDATE (no DELETE)
create policy "orders_staff_select"
  on public.orders for select
  to authenticated
  using (exists (
    select 1 from public.staff_profiles sp
    where sp.user_id = auth.uid() and sp.role in ('manager', 'owner')
  ));

create policy "orders_staff_insert"
  on public.orders for insert
  to authenticated
  with check (exists (
    select 1 from public.staff_profiles sp
    where sp.user_id = auth.uid() and sp.role in ('manager', 'owner')
  ));

create policy "orders_staff_update"
  on public.orders for update
  to authenticated
  using (exists (
    select 1 from public.staff_profiles sp
    where sp.user_id = auth.uid() and sp.role in ('manager', 'owner')
  ))
  with check (exists (
    select 1 from public.staff_profiles sp
    where sp.user_id = auth.uid() and sp.role in ('manager', 'owner')
  ));

-- order_items: ZERO anon policies; Manager & Owner SELECT/INSERT (no DELETE)
create policy "order_items_staff_select"
  on public.order_items for select
  to authenticated
  using (exists (
    select 1 from public.staff_profiles sp
    where sp.user_id = auth.uid() and sp.role in ('manager', 'owner')
  ));

create policy "order_items_staff_insert"
  on public.order_items for insert
  to authenticated
  with check (exists (
    select 1 from public.staff_profiles sp
    where sp.user_id = auth.uid() and sp.role in ('manager', 'owner')
  ));

-- loyalty_members: ZERO anon policies; Manager & Owner SELECT only
create policy "loyalty_staff_select"
  on public.loyalty_members for select
  to authenticated
  using (exists (
    select 1 from public.staff_profiles sp
    where sp.user_id = auth.uid() and sp.role in ('manager', 'owner')
  ));

-- 5. Harden save_floor_layout to SECURITY INVOKER + explicit staff guard
create or replace function public.save_floor_layout(p_tables jsonb)
returns setof public.restaurant_tables
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.staff_profiles
    where user_id = auth.uid() and role in ('manager', 'owner')
  ) then
    raise exception 'Unauthorized: staff authentication required';
  end if;

  if p_tables is null
     or jsonb_typeof(p_tables) <> 'array'
     or jsonb_array_length(p_tables) = 0 then
    raise exception 'p_tables must be a non-empty JSON array';
  end if;

  delete from public.restaurant_tables
  where number not in (
    select trim(elem->>'number')
    from jsonb_array_elements(p_tables) as elem
    where nullif(trim(elem->>'number'), '') is not null
  );

  insert into public.restaurant_tables (
    number, label, token, zone, seats, is_active, display_order,
    x, y, width, depth, rotation, shape, aligned_wall, is_locked, updated_at
  )
  select
    trim(t.elem->>'number'),
    coalesce(nullif(trim(t.elem->>'label'), ''), 'Table ' || trim(t.elem->>'number')),
    coalesce(nullif(trim(t.elem->>'token'), ''), 'tbl_vdp_' || trim(t.elem->>'number')),
    coalesce(nullif(trim(t.elem->>'zone'), ''), 'Main Dining'),
    greatest(1, least(16, coalesce((t.elem->>'seats')::integer, 4))),
    coalesce((t.elem->>'is_active')::boolean, true),
    coalesce((t.elem->>'display_order')::integer, t.ord::integer),
    coalesce((t.elem->>'x')::double precision, 8.0),
    coalesce((t.elem->>'y')::double precision, 4.0),
    greatest(0.7, least(5.0, coalesce((t.elem->>'width')::double precision, 1.5))),
    greatest(0.7, least(3.5, coalesce((t.elem->>'depth')::double precision, 1.0))),
    coalesce((t.elem->>'rotation')::double precision, 0),
    case
      when t.elem->>'shape' in ('rect', 'round', 'booth') then t.elem->>'shape'
      else 'rect'
    end,
    case
      when t.elem->>'aligned_wall' in ('AB', 'BC', 'CD', 'AD') then t.elem->>'aligned_wall'
      else null
    end,
    coalesce((t.elem->>'is_locked')::boolean, false),
    now()
  from jsonb_array_elements(p_tables) with ordinality as t(elem, ord)
  on conflict (number) do update
  set
    label = excluded.label,
    token = excluded.token,
    zone = excluded.zone,
    seats = excluded.seats,
    is_active = excluded.is_active,
    display_order = excluded.display_order,
    x = excluded.x,
    y = excluded.y,
    width = excluded.width,
    depth = excluded.depth,
    rotation = excluded.rotation,
    shape = excluded.shape,
    aligned_wall = excluded.aligned_wall,
    is_locked = excluded.is_locked,
    updated_at = now();

  return query
  select *
  from public.restaurant_tables
  where is_active = true
  order by display_order asc, number asc;
end;
$$;

revoke all on function public.save_floor_layout(jsonb) from public, anon;
grant execute on function public.save_floor_layout(jsonb) to authenticated;

-- 6. Customer-safe non-PII RPC: check-in / update guest count for a table
create or replace function public.customer_check_in_table(
  p_table_number text,
  p_guest_count integer default 2
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_raw_digits text := regexp_replace(coalesce(p_table_number, ''), '\D', '', 'g');
  v_table text;
  v_guests integer := greatest(1, least(16, coalesce(p_guest_count, 2)));
  v_session record;
  v_session_id text;
  v_next_order_no integer := 1;
  v_now timestamptz := now();
begin
  if v_raw_digits = '' then
    raise exception 'Invalid table number';
  end if;
  v_table := lpad(v_raw_digits, 2, '0');

  perform pg_advisory_xact_lock(hashtext('table:' || v_table));

  if not exists (
    select 1 from public.restaurant_tables
    where number = v_table and is_active = true
  ) then
    raise exception 'Table % does not exist or is inactive', v_table;
  end if;

  select id, table_number, guest_count, status, check_in_at
  into v_session
  from public.table_sessions
  where table_number = v_table and status = 'in'
  order by check_in_at desc
  limit 1;

  if v_session.id is not null then
    update public.table_sessions
    set guest_count = v_guests
    where id = v_session.id
    returning id, table_number, guest_count, status, check_in_at into v_session;
  else
    v_session_id := 'SES-' || floor(extract(epoch from v_now) * 1000)::text || '-' || v_table;
    insert into public.table_sessions (id, table_number, guest_count, check_in_at, status, total_spent)
    values (v_session_id, v_table, v_guests, v_now, 'in', 0)
    returning id, table_number, guest_count, status, check_in_at into v_session;
  end if;

  select count(*) + 1 into v_next_order_no
  from public.orders
  where session_id = v_session.id;

  return jsonb_build_object(
    'id', v_session.id,
    'tableNumber', v_session.table_number,
    'guestCount', v_session.guest_count,
    'status', v_session.status,
    'checkInAt', v_session.check_in_at,
    'nextOrderNo', v_next_order_no
  );
end;
$$;

revoke all on function public.customer_check_in_table(text, integer) from public;
grant execute on function public.customer_check_in_table(text, integer) to anon, authenticated;

-- 7. Customer-safe non-PII RPC: fetch active session & non-PII orders for ONE table
create or replace function public.customer_get_table_state(
  p_table_number text,
  p_order_ids text[] default '{}'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_raw_digits text := regexp_replace(coalesce(p_table_number, ''), '\D', '', 'g');
  v_table text;
  v_session record;
  v_next_order_no integer := 1;
  v_orders jsonb := '[]'::jsonb;
begin
  if v_raw_digits = '' then
    return jsonb_build_object('session', null, 'nextOrderNo', 1, 'orders', '[]'::jsonb);
  end if;
  v_table := lpad(v_raw_digits, 2, '0');

  select id, table_number, guest_count, status, check_in_at
  into v_session
  from public.table_sessions
  where table_number = v_table and status = 'in' and is_seed = false
  order by check_in_at desc
  limit 1;

  if v_session.id is not null then
    select count(*) + 1 into v_next_order_no
    from public.orders
    where session_id = v_session.id;
  else
    select count(*) + 1 into v_next_order_no
    from public.orders
    where table_number = v_table and is_seed = false and status <> 'delivered';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', o.id,
        'tableNumber', o.table_number,
        'tableOrderNumber', o.table_order_number,
        'displayOrderNo', o.display_order_no,
        'guestCount', o.guest_count,
        'sessionId', o.session_id,
        'totalAmount', o.total_amount,
        'status', o.status,
        'notes', o.notes,
        'loyalty', null,
        'createdAt', o.created_at,
        'updatedAt', o.updated_at,
        'items', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'itemId', oi.item_id,
              'name', oi.name,
              'category', oi.category,
              'source', oi.source,
              'image', oi.image,
              'quantity', oi.quantity,
              'unitPrice', oi.unit_price,
              'addons', oi.addons,
              'lineTotal', oi.line_total
            )
          )
          from public.order_items oi
          where oi.order_id = o.id
        ), '[]'::jsonb)
      )
      order by o.created_at desc
    ),
    '[]'::jsonb
  )
  into v_orders
  from public.orders o
  where o.table_number = v_table
    and o.is_seed = false
    and (
      (v_session.id is not null and o.session_id = v_session.id)
      or o.status <> 'delivered'
      or o.id = any(coalesce(p_order_ids, '{}'))
    );

  return jsonb_build_object(
    'session', case when v_session.id is not null then
      jsonb_build_object(
        'id', v_session.id,
        'tableNumber', v_session.table_number,
        'guestCount', v_session.guest_count,
        'status', v_session.status,
        'checkInAt', v_session.check_in_at,
        'orderIds', '[]'::jsonb,
        'totalSpent', 0
      )
      else null end,
    'nextOrderNo', v_next_order_no,
    'orders', v_orders
  );
end;
$$;

revoke all on function public.customer_get_table_state(text, text[]) from public;
grant execute on function public.customer_get_table_state(text, text[]) to anon, authenticated;

-- 8. Hardened atomic place_table_order RPC (server-side pricing, stock, table & lock validation)
create or replace function public.place_table_order(
  p_table_number text,
  p_guest_count integer,
  p_total_amount integer,
  p_notes text,
  p_loyalty_name text,
  p_loyalty_phone text,
  p_loyalty_eligible boolean,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_raw_digits text := regexp_replace(coalesce(p_table_number, ''), '\D', '', 'g');
  v_table text;
  v_session_id text;
  v_session_guests integer;
  v_table_order_num integer;
  v_order_seq bigint;
  v_order_id text;
  v_display_no text;
  v_clean_phone text := nullif(regexp_replace(coalesce(p_loyalty_phone, ''), '\D', '', 'g'), '');
  v_clean_name text := nullif(left(trim(coalesce(p_loyalty_name, '')), 80), '');
  v_clean_notes text := nullif(left(trim(coalesce(p_notes, '')), 300), '');
  v_min_bill integer := 100;
  v_points_divisor integer := 20;
  v_loyalty_eligible boolean := false;
  v_points_earned integer := 0;
  v_now timestamptz := now();
  v_elem jsonb;
  v_dish record;
  v_qty integer;
  v_addon_cost integer;
  v_valid_addons jsonb;
  v_req_addon text;
  v_matched_addon jsonb;
  v_unit_price integer;
  v_line_total integer;
  v_server_total integer := 0;
  v_validated_items jsonb := '[]'::jsonb;
begin
  if v_raw_digits = '' then
    raise exception 'Invalid table number';
  end if;
  v_table := lpad(v_raw_digits, 2, '0');

  -- Serialize concurrent orders/check-ins for the same table
  perform pg_advisory_xact_lock(hashtext('table:' || v_table));

  if not exists (
    select 1 from public.restaurant_tables
    where number = v_table and is_active = true
  ) then
    raise exception 'Table % does not exist or is inactive', v_table;
  end if;

  if p_items is null
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 then
    raise exception 'Order must contain at least one item';
  end if;

  if jsonb_array_length(p_items) > 50 then
    raise exception 'Order cannot exceed 50 line items';
  end if;

  if v_clean_phone is not null and length(v_clean_phone) <> 10 then
    raise exception 'Invalid 10-digit mobile number';
  end if;

  -- Validate every line item against authoritative public.menu_items
  for v_elem in select * from jsonb_array_elements(p_items)
  loop
    select id, name, category, source, image, price, addons, is_available
    into v_dish
    from public.menu_items
    where id = trim(coalesce(v_elem->>'itemId', ''));

    if not found then
      raise exception 'Menu item not found: %', coalesce(v_elem->>'itemId', 'unknown');
    end if;

    if not v_dish.is_available then
      raise exception 'Item is currently sold out: %', v_dish.name;
    end if;

    v_qty := greatest(1, least(25, coalesce((v_elem->>'quantity')::integer, 1)));
    v_addon_cost := 0;
    v_valid_addons := '[]'::jsonb;

    if v_elem ? 'addons' and jsonb_typeof(v_elem->'addons') = 'array' and v_dish.addons is not null and jsonb_typeof(v_dish.addons) = 'array' then
      for v_req_addon in select trim(x) from jsonb_array_elements_text(v_elem->'addons') as x
      loop
        select a into v_matched_addon
        from jsonb_array_elements(v_dish.addons) as a
        where lower(trim(coalesce(a->>'name', ''))) = lower(v_req_addon)
        limit 1;

        if v_matched_addon is not null then
          v_addon_cost := v_addon_cost + greatest(0, coalesce((v_matched_addon->>'price')::integer, 0));
          v_valid_addons := v_valid_addons || to_jsonb(v_matched_addon->>'name');
        end if;
      end loop;
    end if;

    v_unit_price := v_dish.price + v_addon_cost;
    v_line_total := v_unit_price * v_qty;
    v_server_total := v_server_total + v_line_total;

    v_validated_items := v_validated_items || jsonb_build_object(
      'itemId', v_dish.id,
      'name', v_dish.name,
      'category', v_dish.category,
      'source', v_dish.source,
      'image', v_dish.image,
      'quantity', v_qty,
      'unitPrice', v_unit_price,
      'addons', v_valid_addons,
      'lineTotal', v_line_total
    );
  end loop;

  if v_server_total <= 0 then
    raise exception 'Computed order total must be greater than zero';
  end if;

  -- Load authoritative loyalty rules from restaurant_settings
  select
    coalesce(loyalty_min_bill, 100),
    greatest(1, coalesce(loyalty_points_divisor, 20))
  into v_min_bill, v_points_divisor
  from public.restaurant_settings
  where id = 'default'
  limit 1;

  v_loyalty_eligible := v_server_total > v_min_bill;

  -- Ensure active session for table
  select id, guest_count into v_session_id, v_session_guests
  from public.table_sessions
  where table_number = v_table and status = 'in'
  order by check_in_at desc
  limit 1;

  if v_session_id is null then
    v_session_id := 'SES-' || floor(extract(epoch from v_now) * 1000)::text || '-' || v_table;
    v_session_guests := greatest(1, least(16, coalesce(p_guest_count, 2)));
    insert into public.table_sessions (id, table_number, guest_count, customer_name, check_in_at, status, total_spent)
    values (v_session_id, v_table, v_session_guests, v_clean_name, v_now, 'in', 0);
  elsif v_clean_name is not null then
    update public.table_sessions
    set customer_name = coalesce(customer_name, v_clean_name)
    where id = v_session_id;
  end if;

  -- Award loyalty points using server-computed total only
  if v_clean_phone is not null then
    if v_loyalty_eligible then
      v_points_earned := greatest(1, floor(v_server_total / v_points_divisor));
    end if;
    insert into public.loyalty_members (phone, name, points, visits_count, total_spend, created_at, updated_at)
    values (v_clean_phone, coalesce(v_clean_name, 'Guest'), v_points_earned, 1, v_server_total, v_now, v_now)
    on conflict (phone) do update set
      name = coalesce(nullif(excluded.name, 'Guest'), public.loyalty_members.name),
      points = public.loyalty_members.points + v_points_earned,
      visits_count = public.loyalty_members.visits_count + 1,
      total_spend = public.loyalty_members.total_spend + v_server_total,
      updated_at = v_now;
  end if;

  select coalesce(max(table_order_number), 0) + 1 into v_table_order_num
  from public.orders
  where session_id = v_session_id;

  v_order_seq := nextval('public.order_number_seq');
  v_order_id := 'ORD-' || v_order_seq::text;
  v_display_no := 'T' || v_table || '-' || lpad(v_table_order_num::text, 2, '0');

  insert into public.orders (
    id, table_number, table_order_number, display_order_no, guest_count, session_id,
    total_amount, status, notes, loyalty_name, loyalty_phone, loyalty_eligible, created_at, updated_at
  ) values (
    v_order_id, v_table, v_table_order_num, v_display_no, v_session_guests, v_session_id,
    v_server_total, 'received', v_clean_notes,
    v_clean_name, v_clean_phone, v_loyalty_eligible, v_now, v_now
  );

  insert into public.order_items (
    order_id, item_id, name, category, source, image, quantity, unit_price, addons, line_total
  )
  select
    v_order_id,
    item->>'itemId',
    item->>'name',
    item->>'category',
    item->>'source',
    item->>'image',
    (item->>'quantity')::integer,
    (item->>'unitPrice')::integer,
    coalesce(item->'addons', '[]'::jsonb),
    (item->>'lineTotal')::integer
  from jsonb_array_elements(v_validated_items) as item;

  update public.table_sessions
  set total_spent = total_spent + v_server_total
  where id = v_session_id;

  return jsonb_build_object(
    'id', v_order_id,
    'tableNumber', v_table,
    'tableOrderNumber', v_table_order_num,
    'displayOrderNo', v_display_no,
    'guestCount', v_session_guests,
    'sessionId', v_session_id,
    'totalAmount', v_server_total,
    'status', 'received',
    'notes', v_clean_notes,
    'loyalty', case when v_loyalty_eligible then
      jsonb_build_object('eligible', true)
      else jsonb_build_object('eligible', false) end,
    'items', v_validated_items,
    'createdAt', v_now,
    'updatedAt', v_now
  );
end;
$$;

revoke all on function public.place_table_order(text, integer, integer, text, text, text, boolean, jsonb) from public;
grant execute on function public.place_table_order(text, integer, integer, text, text, text, boolean, jsonb) to anon, authenticated;
