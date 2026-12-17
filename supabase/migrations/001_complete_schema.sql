-- 001_complete_schema.sql
-- Adds restaurant_settings, restaurant_tables, menu_categories, menu_items
-- plus is_seed flags on table_sessions & orders and Realtime publication.

create table if not exists public.restaurant_settings (
  id text primary key default 'default',
  name text not null,
  tagline text not null,
  tax_note text not null,
  open_hour integer not null default 10,
  open_min integer not null default 0,
  close_hour integer not null default 23,
  close_min integer not null default 0,
  loyalty_min_bill integer not null default 100,
  loyalty_points_divisor integer not null default 20,
  loyalty_rules jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.restaurant_tables (
  number text primary key,
  label text not null,
  token text not null unique,
  zone text not null,
  seats integer not null default 4,
  is_active boolean not null default true,
  display_order integer not null default 1
);

create table if not exists public.menu_categories (
  id text primary key,
  name text not null unique,
  source text not null check (source in ('id-main', 'chaat')),
  cover_image text not null,
  display_order integer not null default 1,
  is_active boolean not null default true
);

create table if not exists public.menu_items (
  id text primary key,
  category_id text not null references public.menu_categories(id) on delete cascade,
  source text not null check (source in ('id-main', 'chaat')),
  category text not null,
  name text not null,
  price integer not null check (price > 0),
  image text not null,
  short_desc text,
  spice_level text check (spice_level in ('mild', 'medium', 'spicy')),
  description text,
  availability_label text,
  time_windows jsonb,
  addons jsonb,
  is_veg boolean not null default true,
  is_signature boolean not null default false,
  is_available boolean not null default true,
  display_order integer not null default 1,
  updated_at timestamptz not null default now()
);

create index if not exists idx_menu_items_category_order
  on public.menu_items (category_id, display_order);
create index if not exists idx_menu_items_source_avail
  on public.menu_items (source, is_available);

alter table public.table_sessions
  add column if not exists is_seed boolean not null default false;
alter table public.orders
  add column if not exists is_seed boolean not null default false;

create index if not exists idx_orders_seed_created
  on public.orders (is_seed, created_at desc);
create index if not exists idx_sessions_seed_checkin
  on public.table_sessions (is_seed, check_in_at desc);

alter table public.restaurant_settings enable row level security;
alter table public.restaurant_tables enable row level security;
alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;

create policy "allow_all_restaurant_settings" on public.restaurant_settings for all using (true) with check (true);
create policy "allow_all_restaurant_tables" on public.restaurant_tables for all using (true) with check (true);
create policy "allow_all_menu_categories" on public.menu_categories for all using (true) with check (true);
create policy "allow_all_menu_items" on public.menu_items for all using (true) with check (true);

alter publication supabase_realtime add table public.restaurant_settings;
alter publication supabase_realtime add table public.restaurant_tables;
alter publication supabase_realtime add table public.menu_categories;
alter publication supabase_realtime add table public.menu_items;
alter publication supabase_realtime add table public.loyalty_members;
