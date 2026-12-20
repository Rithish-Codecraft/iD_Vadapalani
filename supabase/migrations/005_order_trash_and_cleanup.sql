-- 005_order_trash_and_cleanup.sql
-- Adds soft-delete Trash support (orders.deleted_at) and SECURITY DEFINER RPCs
-- for trashing, restoring, permanently deleting, emptying trash, and clearing demo data.

alter table public.orders
  add column if not exists deleted_at timestamptz;

create index if not exists idx_orders_deleted_created
  on public.orders (deleted_at, created_at desc);

create or replace function public.customer_get_table_state(p_table_number text, p_order_ids text[] default '{}'::text[])
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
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
    where session_id = v_session.id and deleted_at is null;
  else
    select count(*) + 1 into v_next_order_no
    from public.orders
    where table_number = v_table and is_seed = false and deleted_at is null and status <> 'delivered';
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
    and o.deleted_at is null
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
$function$;

create or replace function public.trash_order(p_order_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session_id text;
begin
  update public.orders
  set deleted_at = now(), updated_at = now()
  where id = p_order_id
  returning session_id into v_session_id;

  if v_session_id is not null then
    update public.table_sessions
    set total_spent = coalesce((
      select sum(total_amount)
      from public.orders
      where session_id = v_session_id and deleted_at is null
    ), 0)
    where id = v_session_id;
  end if;
end;
$$;

create or replace function public.restore_order(p_order_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session_id text;
begin
  update public.orders
  set deleted_at = null, updated_at = now()
  where id = p_order_id
  returning session_id into v_session_id;

  if v_session_id is not null then
    update public.table_sessions
    set total_spent = coalesce((
      select sum(total_amount)
      from public.orders
      where session_id = v_session_id and deleted_at is null
    ), 0)
    where id = v_session_id;
  end if;
end;
$$;

create or replace function public.permanently_delete_order(p_order_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session_id text;
begin
  select session_id into v_session_id
  from public.orders
  where id = p_order_id;

  delete from public.order_items where order_id = p_order_id;
  delete from public.orders where id = p_order_id;

  if v_session_id is not null then
    update public.table_sessions
    set total_spent = coalesce((
      select sum(total_amount)
      from public.orders
      where session_id = v_session_id and deleted_at is null
    ), 0)
    where id = v_session_id;
  end if;
end;
$$;

create or replace function public.empty_trashed_orders()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sessions text[];
  v_deleted integer := 0;
begin
  select coalesce(array_agg(distinct session_id), '{}'::text[])
  into v_sessions
  from public.orders
  where deleted_at is not null and session_id is not null;

  delete from public.order_items
  where order_id in (select id from public.orders where deleted_at is not null);

  delete from public.orders where deleted_at is not null;
  get diagnostics v_deleted = row_count;

  if array_length(v_sessions, 1) > 0 then
    update public.table_sessions ts
    set total_spent = coalesce((
      select sum(o.total_amount)
      from public.orders o
      where o.session_id = ts.id and o.deleted_at is null
    ), 0)
    where ts.id = any(v_sessions);
  end if;

  return v_deleted;
end;
$$;

create or replace function public.clear_demo_orders_and_sessions()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.order_items
  where order_id in (select id from public.orders where is_seed = false);

  delete from public.orders where is_seed = false;
  delete from public.table_sessions where is_seed = false;
end;
$$;

grant execute on function public.trash_order(text) to anon, authenticated;
grant execute on function public.restore_order(text) to anon, authenticated;
grant execute on function public.permanently_delete_order(text) to anon, authenticated;
grant execute on function public.empty_trashed_orders() to anon, authenticated;
grant execute on function public.clear_demo_orders_and_sessions() to anon, authenticated;
