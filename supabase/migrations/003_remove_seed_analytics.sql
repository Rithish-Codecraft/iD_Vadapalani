-- Remove all dummy/seeded historical orders, sessions, and loyalty records
-- while keeping real live orders, sessions, catalog, tables, and settings intact.
delete from public.order_items
where order_id in (select id from public.orders where is_seed = true);

delete from public.orders
where is_seed = true;

delete from public.table_sessions
where is_seed = true;

delete from public.loyalty_members
where phone in (
  '9840112201', '9840112202', '9840112203', '9840112204', '9840112205',
  '9840112206', '9840112207', '9840112208', '9840112209', '9840112210'
);
