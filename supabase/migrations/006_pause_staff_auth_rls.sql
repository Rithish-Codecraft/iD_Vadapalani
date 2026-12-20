-- 006_pause_staff_auth_rls.sql
-- TEMPORARILY pauses staff login requirement for /manager and /owner portals
-- while keeping loyalty_members locked, no DELETE on orders/sessions, and
-- place_table_order server-side validation intact.
-- To resume auth: drop all temp_auth_paused_* policies, restore the staff_profiles
-- guard inside save_floor_layout, revoke anon execute on save_floor_layout,
-- and set STAFF_AUTH_PAUSED = false in src/components/auth/StaffAuthGate.tsx.

drop policy if exists "temp_auth_paused_orders_select" on public.orders;
drop policy if exists "temp_auth_paused_orders_insert" on public.orders;
drop policy if exists "temp_auth_paused_orders_update" on public.orders;
drop policy if exists "temp_auth_paused_order_items_select" on public.order_items;
drop policy if exists "temp_auth_paused_order_items_insert" on public.order_items;
drop policy if exists "temp_auth_paused_sessions_select" on public.table_sessions;
drop policy if exists "temp_auth_paused_sessions_insert" on public.table_sessions;
drop policy if exists "temp_auth_paused_sessions_update" on public.table_sessions;
drop policy if exists "temp_auth_paused_menu_items_update" on public.menu_items;
drop policy if exists "temp_auth_paused_tables_all" on public.restaurant_tables;

create policy "temp_auth_paused_orders_select"
  on public.orders for select to anon using (true);
create policy "temp_auth_paused_orders_insert"
  on public.orders for insert to anon with check (true);
create policy "temp_auth_paused_orders_update"
  on public.orders for update to anon using (true) with check (true);

create policy "temp_auth_paused_order_items_select"
  on public.order_items for select to anon using (true);
create policy "temp_auth_paused_order_items_insert"
  on public.order_items for insert to anon with check (true);

create policy "temp_auth_paused_sessions_select"
  on public.table_sessions for select to anon using (true);
create policy "temp_auth_paused_sessions_insert"
  on public.table_sessions for insert to anon with check (true);
create policy "temp_auth_paused_sessions_update"
  on public.table_sessions for update to anon using (true) with check (true);

create policy "temp_auth_paused_menu_items_update"
  on public.menu_items for update to anon using (true) with check (true);

create policy "temp_auth_paused_tables_all"
  on public.restaurant_tables for all to anon using (true) with check (true);

create or replace function public.save_floor_layout(p_tables jsonb)
returns setof public.restaurant_tables
language plpgsql
security invoker
set search_path = public
as $$
begin
  -- Staff auth guard temporarily paused; restore when STAFF_AUTH_PAUSED = false.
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

grant execute on function public.save_floor_layout(jsonb) to anon, authenticated;
