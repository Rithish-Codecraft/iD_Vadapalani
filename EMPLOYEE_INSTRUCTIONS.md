# Employee No. 1 — Onboarding & Implementation Instructions

> **Project:** iD Vadapalani (`Everyday Soulfull · Nexus Vijaya Mall`)  
> **Repository:** [`Rithish-Codecraft/iD_Vadapalani`](https://github.com/Rithish-Codecraft/iD_Vadapalani)  
> **Project Head:** Rithish (`@Rithish-Codecraft`)  
> **Related Docs:** [`WORKS.md`](./WORKS.md) · [`PROJECT_NOTES.md`](./PROJECT_NOTES.md) · [`README.md`](./README.md) · [`AGENTS.md`](./AGENTS.md)

Welcome to the project! This guide tells **Employee No. 1** exactly how to run the app locally, which tasks to tackle first, how each task should be implemented against the current codebase, and how to update docs and push to GitHub.

---

## 1. Quick Start & Local Setup

1. **Pull the latest code:**
   ```bash
   git clone https://github.com/Rithish-Codecraft/iD_Vadapalani.git
   # or if already cloned:
   git pull origin main
   ```
2. **Install dependencies:**
   ```bash
   npm install
   ```
3. **Environment variables (`.env.local` — optional for local dev):**
   - Ask the Project Head privately for `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` if you need to test against the live Supabase database.
   - **Without `.env.local`**, the app automatically uses the local Vite dev middleware (`/api/orders`, `/api/sessions/*` → `data/store.json`) and `localStorage` + `BroadcastChannel` fallbacks.
   - **Never** commit `.env.local` to GitHub.
4. **Start the dev server (port `5173`):**
   ```bash
   npm run dev
   ```
5. **Local test URLs:**
   - **Customer Portal:** `http://localhost:5173/?table=01&time=13:00`  
     *(Use `?time=HH:MM` to test menu availability and bypass the off-hours popup outside `10:00 AM – 11:00 PM`.)*
   - **Manager Portal:** `http://localhost:5173/manager`
   - **Owner Dashboard:** `http://localhost:5173/owner`

---

## 2. Sprint 1 Task Queue (Execute in Order)

Check [`WORKS.md`](./WORKS.md) for current task statuses. Execute the assigned Sprint 1 tasks in this exact order:

`W-003` → `W-002` → `W-005` → `W-004` *(plus `W-001` as soon as the official printed menu PDF is shared)*

---

### Task #1 (Start Immediately) — `W-003`: Gate Demo Buttons in Manager Portal

- **Why:** In [`src/apps/ManagerApp.tsx`](./src/apps/ManagerApp.tsx), `Add Sample Order` (`handleAddSampleOrder`, line 115) and `Reset Queue` (`handleClearDemo` → `clearAllDemoData()`, line 180) are currently rendered unconditionally. In production with Supabase connected, clicking **Reset Queue** deletes live `orders` and `table_sessions`.
- **Files to update:** `src/apps/ManagerApp.tsx` (toolbar buttons around lines 343–361).
- **Implementation steps:**
  1. Create a helper flag:
     ```ts
     const showDemoTools =
       import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_TOOLS === 'true';
     ```
  2. Wrap both the **Add Sample Order** button and the **Reset Queue** button inside `{showDemoTools && (...)}`.
- **Verification:**
  - In `npm run dev`, both buttons remain visible for local testing.
  - In `npm run build && npm run preview` (without `VITE_ENABLE_DEMO_TOOLS=true`), both buttons are hidden.

---

### Task #2 (Start Immediately) — `W-002`: Staff PIN / Auth Protection for `/manager` & `/owner`

- **Why:** Anyone visiting `/manager` or `/owner` can currently view revenue analytics, check out tables, or alter live kitchen orders without authentication.
- **Files to create / update:**
  - New component: `src/components/auth/PortalGuard.tsx` (reusable guard for Manager & Owner)
  - `src/App.tsx`
  - `src/apps/ManagerApp.tsx` & `src/apps/OwnerApp.tsx` (optional Lock/Logout button in the header)
  - `src/vite-env.d.ts` (if adding typed `VITE_MANAGER_PIN` / `VITE_OWNER_PIN` env hints)
- **Implementation steps:**
  1. Wrap `<ManagerApp />` and `<OwnerApp />` in `src/App.tsx` with `<PortalGuard role="manager" />` and `<PortalGuard role="owner" />`.
  2. Keep `/` (`<CustomerApp />`) **completely public** with zero login friction.
  3. Read configured PINs from `import.meta.env.VITE_MANAGER_PIN` and `import.meta.env.VITE_OWNER_PIN` (with safe dev-only fallback PINs when `import.meta.env.DEV` is true).
  4. Persist unlocked state per portal in `sessionStorage` so refreshing does not kick staff out mid-shift.
  5. Show clear inline error feedback on an invalid PIN, and add a **Lock** button in the Manager and Owner headers to clear `sessionStorage` and lock the screen.
- **Verification:**
  - Opening `/manager` or `/owner` prompts for a PIN.
  - Wrong PIN shows an error; valid PIN unlocks and survives a page reload.
  - Clicking **Lock** immediately re-locks the portal; `/` remains open for guests.

---

### Task #3 — `W-005`: Table QR Token Validation

- **Why:** [`src/data/tablesData.ts`](./src/data/tablesData.ts) already defines unique tokens (`tbl_vdp_01`..`tbl_vdp_12`) for all 12 tables, but [`src/components/manager/ManagerQrSheet.tsx`](./src/components/manager/ManagerQrSheet.tsx) (line 51) only generates `/?table=${t.number}` and [`src/apps/CustomerApp.tsx`](./src/apps/CustomerApp.tsx) (`getInitialTableFromUrl`) trusts any `?table=` query param without verifying its token.
- **Files to update:**
  - `src/components/manager/ManagerQrSheet.tsx`
  - `src/apps/CustomerApp.tsx`
  - `src/data/tablesData.ts` (helper lookup if useful)
- **Implementation steps:**
  1. In `ManagerQrSheet.tsx`, update `tableUrl` to:
     ```ts
     const tableUrl = `${normalizedBase}/?table=${t.number}&token=${t.token}`;
     ```
  2. In `CustomerApp.tsx` (`getInitialTableFromUrl`), read both `table` and `token` query params.
  3. Validate that `token` matches the corresponding table's `token` in `TABLES`.
  4. If `table` is present without a valid matching `token`, do **not** silently bind the customer to that table — fall back to the table-selection modal and display a brief invalid/expired QR notice.
- **Verification:**
  - `/manager` → **Table QRs** displays QR URLs containing `?table=01&token=tbl_vdp_01`.
  - Valid `?table=01&token=tbl_vdp_01` auto-locks Table 01.
  - Tampered `?table=01&token=wrong` does not auto-lock Table 01.

---

### Task #4 — `W-004`: Replace `OWNER_BASELINES` Mock Data with Live Supabase Analytics

- **Why:** [`src/apps/OwnerApp.tsx`](./src/apps/OwnerApp.tsx) currently adds live orders onto hardcoded baseline numbers from [`src/data/ownerBaselineData.ts`](./src/data/ownerBaselineData.ts) (`OWNER_BASELINES`, e.g., `baseOrders: 54`, `baseRevenue: 24890`).
- **Files to update:**
  - `src/apps/OwnerApp.tsx`
  - `src/services/orderService.ts` (if adding date-filtered queries)
  - `src/data/ownerBaselineData.ts` (retire or move behind an explicit demo flag)
- **Implementation steps:**
  1. Compute `today`, `yesterday`, and `week` metrics (`totalRevenue`, `totalOrders`, `avgOrderValue`, `customersIn`, `customersOut`, `loyaltyBills`, `hourly`, `categories`, `topDishes`, and `recentOutSessions`) directly from real `orders` and `table_sessions` filtered by `createdAt` / `checkInAt` timestamps.
  2. Handle empty periods gracefully (`0` totals and clean empty states in charts/tables).
  3. Verify CSV export reflects the live calculated dataset for the active timeframe.
- **Verification:**
  - With zero orders today, Owner Dashboard shows `0` orders / `₹0` revenue.
  - Placing an order updates `today` revenue, order count, category breakdown, and top dishes accurately.

---

### Task #5 (Blocked Until Client Menu PDF Provided) — `W-001`: Sync Official Dish Prices & GST

- **Status:** Currently `Blocked` in `WORKS.md` waiting on the official Nexus Vijaya Mall printed menu PDF from the Project Head.
- **File to update:** [`src/data/menuData.ts`](./src/data/menuData.ts)
- **Implementation steps (once PDF is shared):**
  1. Audit and update prices for all 68 `MENU_ITEMS` (`ID-001`..`ID-041` and `CHT-001`..`CHT-027`).
  2. Verify `MENU_META.taxNote` and any time-windowed items (`timeWindows`).
  3. Remove/update `MENU_META.priceNote` (`'Sample prototype pricing — sync printed PDF rates anytime.'`).

---

### Upcoming Backlog (After Sprint 1)

- **`W-006` — Persist iD Loyalty Program in Supabase:** Store customer name, 10-digit mobile number, and points ledger in Supabase; enforce the `> ₹100` (`LOYALTY_PROGRAM.minBillAmount`) rule and show earned/redeemable points at checkout.
- **`W-007` — Out-of-Stock (86) Toggle & Order Cancellation in Manager Portal:** Let managers mark items unavailable in real time (synced to `CustomerApp`) and cancel/void an order with a reason.

---

## 3. Product Rules — Do NOT Break

- **No long dish descriptions on customer cards:** Keep dish description text hidden in the customer menu UI (intentional UX decision from commit `386c863`).
- **Keep strict live operating hours & time-window filtering:** Store hours (`10:00 AM – 11:00 PM` in `SHOP_HOURS`), the shop-closed popup, and `?time=HH:MM` query override must remain intact (commit `1065d72`).
- **Preserve brand & media assets:** Keep `/images/id-logo-maroon.png`, `/images/id-logo-white.png`, `/images/id-favicon.png`, and all 68 `.webp` images under `public/images/dishes/`.
- **Preserve 3-tier data fallback:** `Supabase → Vite /api/* → localStorage` in `src/services/orderService.ts` must continue working when `.env.local` is absent.

---

## 4. Mandatory Git, Docs & Push Workflow

Follow this checklist on **every single task**:

1. **Before coding:**
   - Run `git pull origin main`.
   - Update your row in [`WORKS.md`](./WORKS.md) (add your real name + `@github-handle` in Section 1 on your first commit, and set the task's `Status` to `In Progress`).
2. **Code & Verify:**
   - Keep changes focused on one `W-XXX` task per commit/PR.
   - Run `npm run build` (`tsc -b && vite build`) — it **must pass with zero errors**.
3. **Update Documentation:**
   - Update the task's `Status` in [`WORKS.md`](./WORKS.md) to `In Review` (or `Done` if approved).
   - Append a dated summary row to Section 5 of [`PROJECT_NOTES.md`](./PROJECT_NOTES.md).
4. **Commit & Push to GitHub:**
   - Use Task ID in your commit message, e.g.:
     ```bash
     git commit -m "feat(W-003): gate manager demo buttons in production"
     ```
   - Push to GitHub (`git push origin main` or your feature branch if opening a PR).
   - **Never commit** `.env.local`, `.env*.local`, `dist/`, `data/store.json`, or `*.tsbuildinfo`.
