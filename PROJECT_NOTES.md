# Project Notes — iD Vadapalani (`Everyday Soulfull`)

> **Last Updated:** `2026-12-23`  
> **Repository:** [`Rithish-Codecraft/iD_Vadapalani`](https://github.com/Rithish-Codecraft/iD_Vadapalani)  
> **Vercel Project:** `id-vadapalani`  
> **Live URL:** [https://id-vadapalani.vercel.app](https://id-vadapalani.vercel.app) (`/`, `/manager`, `/owner`)  
> **Related Docs:** [`README.md`](./README.md) · [`WORKS.md`](./WORKS.md) · [`EMPLOYEE_INSTRUCTIONS.md`](./EMPLOYEE_INSTRUCTIONS.md) · [`AGENTS.md`](./AGENTS.md)

---

## 1. Project Overview & Client Context

- **Client / Brand:** iD — *Everyday Soulfull*
- **Location:** Nexus Vijaya Mall, Vadapalani, Chennai
- **Goal:** Provide a fast, frictionless QR table-ordering experience for dine-in guests while giving floor managers live kitchen/table control and giving the owner real-time revenue, footfall, and category insights.

---

## 2. Architecture & File Map

### Routing & Hosting
- [`src/App.tsx`](./src/App.tsx): Client-side path router resolving `window.location.pathname`:
  - `/` (default) → `<CustomerApp />`
  - `/manager` → `<ManagerApp />`
  - `/owner` → `<OwnerApp />`
- [`vercel.json`](./vercel.json): Rewrites all non-`/api/` paths to `/index.html` for SPA routing, and schedules private function [`api/db-keepalive.ts`](./api/db-keepalive.ts) (`supabase-keepalive`, `0 */12 * * *` `Asia/Kolkata`) to run a lightweight read-only check on `restaurant_settings`.

### Portal 1: Customer App (`/`)
- Entry: [`src/apps/CustomerApp.tsx`](./src/apps/CustomerApp.tsx)
- Components (`src/components/customer/`): `CategoryShowcase.tsx`, `DishCard.tsx`, `DishDetailModal.tsx`, `CartDrawer.tsx`, `OrderTracker.tsx`
- Menu Data ([`src/data/menuData.ts`](./src/data/menuData.ts)):
  - **68 total dishes**: **41** `id-main` (`ID-001`..`ID-041` series) + **27** `chaat` (`CHT-001`..`CHT-027` series).
  - **11 categories:** `Soft Idlis`, `Fresh Vadas`, `Crisp Dosas`, `Tasty Tiffins & Parottas`, `Combos & Lunch`, `Desserts`, `Beverages`, `Laccha Paratha Rolls`, `Chaat`, `Chaat Combos & Desserts`, `Chaat Beverages & Mojitos`.
  - **Operating hours (`SHOP_HOURS`):** `10:00` to `23:00` (`10:00 AM – 11:00 PM`). Checked via `isShopOpenAt`, `getDurationUntilOpen`, and per-item `isItemAvailableAt`.
  - Supports `?table=XX` and `?time=HH:MM` query parameters.
- Loyalty ([`src/data/loyaltyData.ts`](./src/data/loyaltyData.ts)):
  - `LOYALTY_PROGRAM`: Minimum bill amount `> ₹100` (`minBillAmount: 100`) to earn/redeem points using customer name and 10-digit mobile number.

### Portal 2: Manager App (`/manager`)
- Entry: [`src/apps/ManagerApp.tsx`](./src/apps/ManagerApp.tsx)
- Components (`src/components/manager/`): `TableFloorView.tsx`, `ShopFloorCanvas.tsx`, `MenuManagerView.tsx`, `ManagerQrSheet.tsx`
- Utilities & Services: [`src/utils/floorGeometry.ts`](./src/utils/floorGeometry.ts), [`src/services/layoutService.ts`](./src/services/layoutService.ts), [`src/services/catalogService.ts`](./src/services/catalogService.ts)
- Features:
  - Order lifecycle progression: `received` → `kitchen` → `delivered` with Web Audio chime alert on newly received orders, independent per-column Up/Down sort controls (`Last Order`, `First Order`, `Big Order`, `Small Order`, `Most Items`, `Table No.`) persisted in `localStorage`, and **Move to Trash** with a **Trash** panel (`Restore`, `Delete Forever`, `Empty Trash`) backed by Supabase `orders.deleted_at` + `SECURITY DEFINER` RPCs.
  - **Menu & Stock Tab (`MenuManagerView.tsx`):** Real-time dish stock availability (86) toggles and price updates synced via `catalogService.ts` and Supabase `menu_items`.
  - **Interactive 2D Surface Map & Booking Layout (`A–B–C–D`, `136 m²`):**
    - Exact 4-corner shop geometry (`16m × 10m × 7m`, slanted front `16.28m`, `∠A = 90°`, `∠B = 90°`) with a clean borderless perimeter showing **Kitchen Entrance** near A, **Hand Wash** near D (along A–D), and a **3m-wide Restaurant Entrance** centered along D–C.
    - **3-Color Live Table Statuses:** **Green = Free** (`#DCFCE7`/`#15803D`), **Orange = Order** (`received`/`kitchen`, `#FFEDD5`/`#EA580C`), and **Blue = Delivered** (`#DBEAFE`/`#1D4ED8`), with a clickable filter bar and direct order-progression buttons (`Send to Kitchen →`, `Mark Delivered ✓`) in the inspector.
    - **Booking Mode:** Click any table on the live SVG 2D surface map to seat guests, monitor/advance live orders & bills, and vacate tables.
    - **Edit Layout Mode:** Drag & drop tables across the floor, add presets (`2-Seat Round`, `4-Seat Rect`, `6-Seat Booth`, `8-Seat Family`), duplicate/remove tables, lock positions, snap to `0.25m` grid, rotate (`0°–180°`), and 1-click align flush/parallel with any of the 4 walls (`Top`, `Right`, `Entrance`, `Kitchen`). Persisted directly to **Supabase PostgreSQL** (`public.restaurant_tables` via atomic `save_floor_layout` RPC & Realtime) with `/api/layout` and `localStorage` fallbacks.
  - Default 12 tables ([`src/data/tablesData.ts`](./src/data/tablesData.ts)): `01`–`12` (`tbl_vdp_01`..`tbl_vdp_12`) across `Main Dining`, `Family Booth`, and `Mall Atrium`.

### Portal 3: Owner Dashboard (`/owner`)
- Entry: [`src/apps/OwnerApp.tsx`](./src/apps/OwnerApp.tsx)
- Components (`src/components/owner/`): `HourlySalesChart.tsx`
- Live Analytics: Static `ownerBaselineData.ts` was removed in favor of live Supabase queries (`catalogService.ts`, `loyaltyService.ts`, `orderService.ts`, `supabase/migrations/`).

---

## 3. 3-Tier Data & Realtime Sync Layer

Implemented across [`src/services/orderService.ts`](./src/services/orderService.ts), [`src/lib/supabase.ts`](./src/lib/supabase.ts), and [`vite.config.ts`](./vite.config.ts):

1. **Tier 1 — Primary (Supabase PostgreSQL & Realtime):**
   - Active when `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are configured.
   - Tables queried: `orders`, `order_items`, `table_sessions`.
   - Order placement calls Supabase RPC `place_table_order`.
   - Realtime updates subscribe to `postgres_changes` on `orders` and `table_sessions`.
2. **Tier 2 — Dev Server Fallback (Vite Middleware):**
   - `ordersApiPlugin()` in `vite.config.ts` handles `/api/orders` and `/api/sessions` (`/checkin`, `/checkout`) and persists JSON state to `data/store.json` (gitignored).
3. **Tier 3 — Offline / Browser Fallback:**
   - Uses `localStorage` keys `id_vadapalani_orders_v2` and `id_vadapalani_sessions_v2` paired with `BroadcastChannel` (`id-vadapalani-sync`) and `storage` event listeners.

---

## 4. Key Product & Design Decisions

- **No verbose dish descriptions in Customer UI:** Long dish descriptions are intentionally hidden from customer-facing menu cards (commit `386c863`) to keep ordering fast (2–3 taps).
- **Strict live time-window filtering:** Dishes are filtered by live store/window time without displaying raw timing strings on cards; outside `10:00 AM – 11:00 PM`, a shop-closed modal is displayed (commit `1065d72`).
- **Prototype menu pricing:** `MENU_META.priceNote` currently notes sample prototype pricing pending final sync with the printed Nexus Vijaya Mall PDF menu (tracked as `W-001` in [`WORKS.md`](./WORKS.md)).
- **Luxury Heritage Dining Design System & Unified Desktop POS Shell:**
  - **Typography:** Google Fonts **`Fraunces`** (optical-size variable display serif used strictly for `>=24px` editorial headlines, hero `h1`, section headers, and QR tent titles) paired with **`Plus Jakarta Sans`** (crisp UI sans for dish titles, KPI numerals, KDS tickets, and controls).
  - **Elevation & Surface Craft:** Reusable `.surface-card`, `.surface-card-interactive`, and velvety `.pine-luxury-surface` tokens in `src/index.css` with layered warm shadows and subtle radial brass sheen.
  - **Warm Luxury Palette:** Ivory linen canvas (`#FAF7F2`), porcelain `#FFFFFF` cards, warm parchment `#F2ECE1` / `#EDE6D8` subtle tracks, hairline `#E7DFD1` borders, Charcoal Espresso ink (`#1A1A18`), Warm Stone secondary ink (`#635E55`), **Deep Heritage Pine** (`#12261A`) dark sidebar/surfaces, **Forest Emerald** (`#1E4428` / `#2E5D2C`) actions, and **Burnished Brass Gold** (`#B5883B` / `#D4A853` / `#F9F2E3`) accents.
  - **Bespoke Editorial Culinary Imagery (`/`):** Full-bleed hero banner using [`public/images/hero-banner.jpg`](./public/images/hero-banner.jpg) with dark-pine directional scrim, plus a curated horizontal **"Chef's Signatures"** carousel above the photo course grid.
  - **Unified Desktop POS Left Sidebar (`/manager` & `/owner`):** Fixed `248px` Deep Heritage Pine (`#12261A`) left navigation rail on `lg:` desktop (with brass active indicator, live badges, Cloud DB pulse card, cross-portal link, and compact dark-pine mobile/tablet header).
  - **Executive KPI Ribbon & Inline SVG Chart (`/owner`):** Unified Gross Sales hero + hairline-divided metrics card paired with an inline SVG revenue bar + burnished brass guest-arrival trendline chart (`HourlySalesChart.tsx`).
  - **Green Favicon:** `public/images/id-favicon.png` (`128×128`, `?v=5`) with a `#1B3B1A` → `#2E5D2C` rounded gradient tile and centered bold white `iD` mark.
- **Ignore TypeScript incremental build cache:** `*.tsbuildinfo` is ignored in `.gitignore` so local builds do not pollute team commits.

---

## 5. Chronological Update Log

> **Rule:** Every code change, feature addition, or task completion MUST append a row below before pushing to GitHub.

| Date | Commit / Ref | Author | Summary of Changes |
| :--- | :--- | :--- | :--- |
| `2026-12-23` | `ux/guided-order-flow` | Rithish / AI | Added **arrow-driven next-screen order flow & interactive customer guidance** on `/`: new live 3-step [`OrderStepGuide.tsx`](./src/components/customer/OrderStepGuide.tsx) (`Table → Pick Dishes → Book Order →`) with contextual next-action tips, new 4-step [`NavigationGuideModal.tsx`](./src/components/customer/NavigationGuideModal.tsx) (`Guide` button in header & `How to Order` trigger), `Start Ordering →` hero CTA, `Browse →` course tile arrows, `View →` / `Customize →` dish arrows, `Add & Book Order Now →` in `DishDetailModal`, category footer `Next: <Course> →` + `Book Order →` bar, and upgraded `Book Order →` bottom bar & `CartDrawer` checkout CTA. |
| `2026-12-23` | `design/flagship-craft` | Rithish / AI | **Flagship craft polish** across all 3 portals: switched display serif to optical-size **`Fraunces`** (strictly for `>=24px` headings; crisp `Plus Jakarta Sans` for dish titles, KDS headers & KPI numerals), added `.surface-card` / `.surface-card-interactive` / `.pine-luxury-surface` elevation tokens, **edge-to-edge full-bleed hero** + heritage trust strip + refined pine footer + exact `60px` header/sticky-filter alignment on `/`, numbered editorial course tiles (`01`–`11`), de-cluttered DishCards, **Manager Live Shift Telemetry KPI strip** + grouped sidebar + urgency-aware KDS clocks + `2×` qty badges + empty-column medallions, and **Owner active section rail** + sharp tabular Gross Revenue pills + Peak-Hour chart badge + executive empty panels. |
| `2026-12-23` | `media/studio-wave-1` | Rithish / AI | Upgraded **12 of 68 dishes** to bespoke Luxury Heritage studio photography (`800×640` WebP in `public/images/dishes/`: `id-001`–`004`, `id-006`–`011`, `id-013`, `cht-024`, including 3 category covers & fixing the broken Spiced Buttermilk photo) and added central `?v=2` dish image cache-busting (`withDishImageVersion` in `catalogService.ts`, `CustomerApp.tsx`, `CategoryShowcase.tsx`). Remaining 56 dishes queued pending image-generation quota reset (~4h 37m). |
| `2026-12-23` | `design/luxury-heritage` | Rithish / AI | Complete **Luxury Heritage Dining** redesign across all 3 portals (`/` Customer, `/manager` Manager POS, `/owner` Owner Suite): warm ivory linen (`#FAF7F2`) + deep heritage pine (`#12261A`) + burnished brass gold (`#B5883B`/`#D4A853`), **`Cormorant Garamond` + `Plus Jakarta Sans`**, bespoke editorial South Indian culinary hero banner ([`public/images/hero-banner.jpg`](./public/images/hero-banner.jpg)), curated **"Chef's Signatures"** horizontal carousel, unified **Deep Heritage Pine Desktop POS Left Sidebar** on `/manager` and `/owner`, Stripe/Mercury-style Gross Sales KPI ribbon, smooth inline SVG revenue + brass guest-arrival trendline chart (`HourlySalesChart.tsx`), and harmonized Floor Map, Menu Manager, QR tent cards, and `StaffAuthGate`. |
| `2026-12-23` | `design/ui-overhaul` | Rithish / AI | Flagship **90/10 Neutral-Botanical UI overhaul** across all 3 portals (`/` Customer, `/manager` Manager POS/Floor/Menu/QR, `/owner` Owner Analytics): paired **`Fraunces` + `Plus Jakarta Sans`** typography, frosted white command bars, Welcome Hero Strip, full-bleed photo category grid, pill stock toggles, interactive Revenue/Footfall chart with Y-axis & dark hover tooltips, shimmer skeletons, smooth modal/drawer animations, and fixed `OwnerApp.tsx` KPI (`text-3xl`) & `DishCard.tsx`/`CustomerApp.tsx` utility classes. |
| `2026-12-20` | `8760663` | Rithish / AI | Added **Move to Trash** on every Kitchen Order card plus a **Trash** panel (`Restore`, `Delete Forever`, `Empty Trash`) on `/manager` backed by Supabase `orders.deleted_at` and `SECURITY DEFINER` RPCs (`supabase/migrations/005_order_trash_and_cleanup.sql`, `orderService.ts`, `ManagerApp.tsx`, `vite.config.ts`), and cleared all 4 test orders, 5 order items, and 2 test sessions from live Supabase. |
| `2026-12-19` | `3ace836` | Rithish / AI | Applied the 6-shade green color palette (`#1B3B1A`, `#2E5D2C`, `#5B8F43`, `#8FCF6A`, `#C7E9A5`, `#F3FBE6`) across the entire app (Customer, Manager, 2D Floor Map, QR Print Cards, Owner & Hourly Sales Chart) and regenerated [`public/images/id-favicon.png`](./public/images/id-favicon.png) (`?v=5`). |
| `2026-12-18` | `a53b0eb` | Rithish / AI | Boldened `iD` strokes in [`public/images/id-logo-white.png`](./public/images/id-logo-white.png), regenerated [`public/images/id-favicon.png`](./public/images/id-favicon.png) from the bold logo (`?v=4`), and bumped logo asset cache-busters (`?v=2`). |
| `2026-12-18` | `09a54d4` | Rithish / AI | Updated [`public/images/id-favicon.png`](./public/images/id-favicon.png) to a `#14532D` → `#1E824C` green rounded badge, unified the entire app strictly around 3 shades of green (`#14532D`, `#1E824C`, `#E3F4E8`), and set **Times New Roman** across the entire application. |
| `2026-12-18` | `5fc6054` | Rithish / AI | Updated Table QR card printing (`ManagerQrSheet.tsx`, `index.css`, `ManagerApp.tsx`) to print 1 individual card per page (`105mm × 148mm` A6 card default), embedded the centered `iD` logo inside every QR code (`level="H"`), and removed the raw URL text from the card footer. |
| `2026-12-18` | `8d40733` | Rithish / AI | Added private **Vercel Schedule** `supabase-keepalive` ([`api/db-keepalive.ts`](./api/db-keepalive.ts) + [`vercel.json`](./vercel.json)) running twice daily (`0 */12 * * *` IST) to query `public.restaurant_settings` and keep the Free-plan Supabase project active across idle periods. |
| `2026-12-18` | `ff6e77f` | Rithish / AI | Simplified bottom opening label from `Entrance · 3m` to `Entrance` and applied `'Times New Roman', Times, serif` font styling across all 2D Floor Map SVG labels in `ShopFloorCanvas.tsx`. |
| `2026-12-18` | `bcc5067` | Rithish / AI | Persisted Manager **2D Floor Map** rearrangements directly in **Supabase PostgreSQL** (`supabase/migrations/004_floor_layout_persistence.sql`, `save_floor_layout` RPC, Realtime subscription, polling/drag race-condition guards in `layoutService.ts`, `ManagerApp.tsx`, `TableFloorView.tsx`); removed outer corner/dimension texts and added **Kitchen** (near A on A–D), **Hand Wash** (near D on A–D), and **3m Entrance** (midpoint of D–C) openings in `ShopFloorCanvas.tsx`. |
| `2026-12-18` | `e1df4e4` | Rithish / AI | Added per-column Up/Down (`ArrowUpDown`) sort controls on the 3 Manager KDS columns (`Order Received`, `In Kitchen`, `Order Delivered`) with options for `Last Order`, `First Order`, `Big Order`, `Small Order`, `Most Items`, and `Table No.`, persisted in `localStorage`. |
| `2026-12-18` | `vercel-prod` (`dpl_9oA6A7P5...`) | Rithish / AI | Deployed `f12b046` to Vercel Production (`https://id-vadapalani.vercel.app`) and verified HTTP 200 SPA delivery across `/`, `/manager`, and `/owner`. |
| `2026-12-18` | `f12b046` | Rithish / AI | Made **Botanical Emerald & Sage Green** the main shade across the entire app (`#14532D` → `#15803D` headers, `#15803D` primary CTAs, `#F0F7F2` sage canvas, `#E6F3EA` / `#DCFCE7` wells, `#CFE5D5` borders, `#0F2918` evergreen text) with restrained `#D97706` saffron & `#2563EB` delivered accents. |
| `2026-12-17` | `57d89bb` | Rithish / AI | Applied **Fresh & Modern** color palette (`#2F9E44` primary/CTA, `#F59F00` accent/badges, `#FFFFFF` surface, `#1B2A1E` body text) across `index.html`, `src/index.css`, Customer, Manager (including 2D Floor Map), and Owner portals. |
| `2026-12-17` | `f8c47c9` | Rithish / AI | Refined Manager **Floor Map** & Inspector into a clean, minimalist POS layout (`ShopFloorCanvas.tsx`, `TableFloorView.tsx`, `floorGeometry.ts`, `ManagerApp.tsx`): removed overlapping overlays, watermarks, protruding chairs, and redundant bars; kept `0.16m` wall clearance and refined 3-color **Free / Order / Delivered** surfaces. |
| `2026-12-17` | `a125799` | Rithish / AI | Upgraded Manager **2D Surface Map** (`A–B 16m, B–C 10m, A–D 7m, ∠A/∠B 90°`) with 3 distinct table colors (**Green = Free**, **Orange = Order**, **Blue = Delivered**), clickable live filter strip, and direct order-status transitions (`Send to Kitchen →`, `Mark Delivered ✓`) in `TableFloorView.tsx` & `ShopFloorCanvas.tsx`. |
| `2026-12-17` | *feat/floor-layout* | Rithish / AI | Added interactive **A–B–C–D shop floorplan & booking layout** (`A–B 16m, B–C 10m, A–D 7m, ∠A/∠B 90°, C–D 16.28m, 136 m²`) in Manager Portal (`ShopFloorCanvas.tsx`, `floorGeometry.ts`, `layoutService.ts`, `TableFloorView.tsx`, `/api/layout`) alongside Supabase catalog/menu-stock (`MenuManagerView.tsx`, `catalogService.ts`), loyalty (`loyaltyService.ts`), live Owner analytics (removed `ownerBaselineData.ts`), and `supabase/migrations/`. |
| `2026-12-17` | *docs/employee-1* | Rithish / AI | Activated **Employee No. 1**; added `EMPLOYEE_INSTRUCTIONS.md` with local setup, Sprint 1 implementation specs (`W-003` → `W-002` → `W-005` → `W-004`), product guardrails, and push workflow; updated `WORKS.md` & `README.md`. |
| `2026-12-17` | `b9c6dfb` | Rithish / AI | Added `README.md`, living `PROJECT_NOTES.md`, `WORKS.md` (Project Head → Employee task board), GitHub Issue/PR templates, and `AGENTS.md` auto-update rules; untracked `tsconfig.app.tsbuildinfo` via `.gitignore`. |
| `2026-12-17` | `c00eac7` | Rithish | Connected Supabase PostgreSQL (`place_table_order` RPC, `orders`, `order_items`, `table_sessions`) and Realtime sync across Customer, Manager, and Owner portals. |
| `2026-12-17` | `7657b6f` | Rithish | Replaced all 68 dish images with unique real food photographs (`/images/dishes/*.webp`). |
| `2026-12-17` | `1a6d447` | Rithish | Added official iD logo (`id-logo-maroon.png`, `id-logo-white.png`) to top nav bars and favicon (`id-favicon.png`). |
| `2026-12-17` | `0a4be47` | Rithish | Overhauled customer ordering UX: 2–3 tap flow, compact horizontal cards, quick filters (`bestseller`, `under120`, `combos`), and refined theme. |
| `2026-12-17` | `b81a8ef` | Rithish | Added category-first showcase menu landing (`CategoryShowcase.tsx`). |
| `2026-12-16` | `1065d72` | Rithish | Filtered customer menu strictly by live time, hid dish timing text, and added shop-closed popup (`10:00 AM – 11:00 PM`). |
| `2026-12-16` | `386c863` | Rithish | Removed dish description text from customer menu UI. |
| `2026-12-16` | `3c5d448` | Rithish | Isolated Customer (`/`), Manager (`/manager`), and Owner (`/owner`) web apps with dish photos and analytics. |
| `2026-12-16` | `5494fdd` | Rithish | Initial commit: iD Vadapalani QR table ordering prototype. |
