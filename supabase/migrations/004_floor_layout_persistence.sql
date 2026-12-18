-- 004_floor_layout_persistence.sql
-- Adds 2D floor layout coordinates and geometry columns to public.restaurant_tables
-- plus an atomic save_floor_layout RPC for Manager 2D Floor Map persistence.

alter table public.restaurant_tables
  add column if not exists x double precision,
  add column if not exists y double precision,
  add column if not exists width double precision not null default 1.5,
  add column if not exists depth double precision not null default 1.0,
  add column if not exists rotation double precision not null default 0,
  add column if not exists shape text not null default 'rect'
    check (shape in ('rect', 'round', 'booth')),
  add column if not exists aligned_wall text
    check (aligned_wall in ('AB', 'BC', 'CD', 'AD')),
  add column if not exists is_locked boolean not null default false,
  add column if not exists updated_at timestamptz not null default now();

-- Backfill existing default rows only when coordinates are missing
update public.restaurant_tables as t
set
  x = v.x,
  y = v.y,
  width = v.width,
  depth = v.depth,
  rotation = v.rotation,
  shape = v.shape,
  aligned_wall = v.aligned_wall,
  updated_at = now()
from (
  values
    ('01',  2.00, 0.66, 1.50, 1.00,  0.00, 'rect',  'AB'),
    ('02',  5.00, 0.66, 1.50, 1.00,  0.00, 'rect',  'AB'),
    ('03',  8.00, 0.66, 1.00, 1.00,  0.00, 'round', 'AB'),
    ('04', 11.00, 0.66, 1.50, 1.00,  0.00, 'rect',  'AB'),
    ('05', 13.80, 0.66, 1.00, 1.00,  0.00, 'round', 'AB'),
    ('06',  3.40, 3.60, 1.50, 1.00,  0.00, 'rect',  null),
    ('07',  7.40, 3.80, 2.10, 1.10,  0.00, 'booth', null),
    ('08', 11.20, 4.00, 2.10, 1.10,  0.00, 'booth', null),
    ('09', 15.29, 3.60, 2.10, 1.10, 90.00, 'booth', 'BC'),
    ('10', 15.29, 7.20, 2.40, 1.10, 90.00, 'booth', 'BC'),
    ('11',  3.99, 7.08, 1.60, 1.00, 10.62, 'rect',  'CD'),
    ('12', 11.40, 8.46, 1.60, 1.00, 10.62, 'rect',  'CD')
) as v(number, x, y, width, depth, rotation, shape, aligned_wall)
where t.number = v.number
  and (t.x is null or t.y is null);

create or replace function public.save_floor_layout(p_tables jsonb)
returns setof public.restaurant_tables
language plpgsql
security definer
set search_path = public
as $$
begin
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
    number,
    label,
    token,
    zone,
    seats,
    is_active,
    display_order,
    x,
    y,
    width,
    depth,
    rotation,
    shape,
    aligned_wall,
    is_locked,
    updated_at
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
