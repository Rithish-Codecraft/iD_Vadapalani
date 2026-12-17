# iD Vadapalani — QR Table Ordering & Restaurant Operations Suite

> **Everyday Soulfull · Nexus Vijaya Mall, Vadapalani (Chennai)**

A three-portal web application for QR-based dine-in table ordering, live Kitchen Display System (KDS) & floor management, and owner revenue/footfall analytics — powered by **React 19**, **Vite 6**, **Supabase PostgreSQL & Realtime**, and **Vercel**.

---

## Live Production URLs

| Portal | Live URL | Purpose |
| :--- | :--- | :--- |
| **Customer Ordering** | [`https://id-vadapalani.vercel.app/`](https://id-vadapalani.vercel.app/) | QR dine-in menu & table ordering (supports `?table=01`) |
| **Manager Console** | [`https://id-vadapalani.vercel.app/manager`](https://id-vadapalani.vercel.app/manager) | Live KDS orders, 2D floor map, menu/stock & table QRs |
| **Owner Dashboard** | [`https://id-vadapalani.vercel.app/owner`](https://id-vadapalani.vercel.app/owner) | Real-time revenue, footfall, category breakdown & CSV export |

---

## Quick Navigation

| Document | Purpose |
| :--- | :--- |
| [**`PROJECT_NOTES.md`**](./PROJECT_NOTES.md) | Living project description, architecture map, design decisions & chronological update log |
| [**`WORKS.md`**](./WORKS.md) | **Works Tab** — future tasks, roadmap & Project Head → Employee task assignments |
| [**`EMPLOYEE_INSTRUCTIONS.md`**](./EMPLOYEE_INSTRUCTIONS.md) | **Employee No. 1 Guide** — local setup, Sprint 1 coding instructions, product rules & push workflow |
| [**`AGENTS.md`**](./AGENTS.md) | Always-on rules for updating notes/tasks and pushing changes directly to GitHub |

---

## Project Summary

The application routes into three isolated portals from [`src/App.tsx`](./src/App.tsx) (with SPA rewrites configured in [`vercel.json`](./vercel.json)):

1. **Customer Portal (`/`)** — [`src/apps/CustomerApp.tsx`](./src/apps/CustomerApp.tsx)
   - QR table ordering (`?table=01`) with automatic guest session check-in.
   - Live operating-hours enforcement (`10:00 AM – 11:00 PM` via `SHOP_HOURS`) with a shop-closed popup outside business hours and `?time=HH:MM` testing override.
   - Category-first showcase menu with **68 dishes** (**41** iD Main + **27** Chaat across **11** categories), unique WebP dish photos (`/images/dishes/`), quick filters (`bestseller`, `under120`, `combos`), add-ons, **iD Loyalty Program** (eligible on bills `> ₹100`), and live order tracking (`received` → `kitchen` → `delivered`).
2. **Manager Portal (`/manager`)** — [`src/apps/ManagerApp.tsx`](./src/apps/ManagerApp.tsx)
   - Three operational tabs: **Orders** (live KDS pipeline with Web Audio chime alerts), **Tables** (12-table floor view across `Main Dining`, `Family Booth`, and `Mall Atrium` with guest check-in/check-out), and **QR** (printable table QR codes).
3. **Owner Dashboard (`/owner`)** — [`src/apps/OwnerApp.tsx`](./src/apps/OwnerApp.tsx)
   - Revenue, order count, average order value (AOV), live footfall (`Customers In` / `Customers Out`), iD Main vs. Chaat revenue split, category breakdown, top dishes, hourly sales chart, and CSV export.

---

## Tech Stack

- **Frontend:** React 19, TypeScript 5.7, Vite 6, Tailwind CSS v4 (`@tailwindcss/vite`)
- **UI & Utilities:** `lucide-react`, `qrcode.react`
- **Backend & Realtime:** Supabase PostgreSQL & Realtime (`@supabase/supabase-js`) with local Vite dev API (`/api/orders`, `/api/sessions/*`) and `localStorage` + `BroadcastChannel` fallbacks
- **Deployment:** Vercel (`id-vadapalani`)

---

## Team Roles & GitHub Collaboration

| Role | Person / Handle | Responsibilities |
| :--- | :--- | :--- |
| **Project Head** | Rithish (`@Rithish-Codecraft`) | Owns product direction, updates [`PROJECT_NOTES.md`](./PROJECT_NOTES.md), assigns tasks in [`WORKS.md`](./WORKS.md) & GitHub Issues, reviews & approves work |
| **Employee No. 1** | *Active / Available (add name & `@github-handle` in [`WORKS.md`](./WORKS.md))* | Follows [`EMPLOYEE_INSTRUCTIONS.md`](./EMPLOYEE_INSTRUCTIONS.md), picks up `Assigned` tasks from [`WORKS.md`](./WORKS.md), implements & builds, updates task status & [`PROJECT_NOTES.md`](./PROJECT_NOTES.md), commits with Task IDs (`feat(W-003): ...`), and pushes to GitHub |

---

## Local Development & Environment Setup

```bash
npm install
npm run dev      # Starts Vite dev server on port 5173 (with local /api/* fallback)
npm run build    # Type-checks (tsc -b) and builds production bundle to dist/
npm run preview  # Previews production build on port 5173
```

### Environment Variables (`.env.local`)

Create a local `.env.local` file (never commit real secrets to GitHub):

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
```

### Useful Testing Query Parameters

- `?table=01` — Open Customer Portal directly for Table 01 (skips table selection modal when shop is open).
- `?time=14:30` — Override current time-of-day (24h `HH:MM`) to test time-window dish filtering and shop-open/closed states.
