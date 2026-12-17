# Works — Future Tasks & Project Head Assignments

> **Last Updated:** `2026-12-17`  
> **Project:** iD Vadapalani (`Everyday Soulfull · Nexus Vijaya Mall`)  
> **Related Docs:** [`EMPLOYEE_INSTRUCTIONS.md`](./EMPLOYEE_INSTRUCTIONS.md) · [`README.md`](./README.md) · [`PROJECT_NOTES.md`](./PROJECT_NOTES.md) · [`AGENTS.md`](./AGENTS.md)

> **Onboarding Notice:** **Employee No. 1 is now active/available.** Start with [`EMPLOYEE_INSTRUCTIONS.md`](./EMPLOYEE_INSTRUCTIONS.md) and execute Sprint 1 in order: **`W-003` → `W-002` → `W-005` → `W-004`**.

This file acts as the live **Works Tab** for tracking upcoming features, bug fixes, and direct task assignments between the **Project Head** and **Employee No. 1**. All updates MUST be committed and pushed to GitHub.

---

## 1. Team Roster

| Role | Name | GitHub Handle | Responsibilities |
| :--- | :--- | :--- | :--- |
| **Project Head** | Rithish | `@Rithish-Codecraft` | Defines priorities, assigns `W-XXX` tasks here and via GitHub Issues, reviews PRs/commits, approves releases |
| **Developer / Employee No. 1** | *Employee No. 1 (Active / Available — update with name)* | *`@github-handle`* | Pulls latest `main`, follows [`EMPLOYEE_INSTRUCTIONS.md`](./EMPLOYEE_INSTRUCTIONS.md), implements assigned `W-XXX` tasks, updates `WORKS.md` & `PROJECT_NOTES.md`, pushes code to GitHub |

---

## 2. Status Legend

- `Backlog` — Planned future work, not yet scheduled for immediate execution.
- `Assigned` — Assigned by the Project Head to the employee; ready to start.
- `In Progress` — Actively being coded by the employee.
- `In Review` — Pushed to GitHub; awaiting Project Head review.
- `Done` — Verified, merged into `main`, and moved/recorded in Completed Works.
- `Blocked` — Waiting on client input, assets, or external access (note blocker in Acceptance Criteria / Notes).

---

## 3. Active & Future Works Board

| ID | Task | Area | Priority | Assigned To | Status | Acceptance Criteria / Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **W-003** | Hide or environment-gate "Add Sample Order" & "Reset Queue" demo buttons in production (`src/apps/ManagerApp.tsx`) | Manager Portal | High | Employee No. 1 | `Assigned` | **Start #1.** Only show demo seed/reset buttons when `import.meta.env.DEV \|\| import.meta.env.VITE_ENABLE_DEMO_TOOLS === 'true'` so live Supabase data cannot be wiped in production. |
| **W-002** | Add PIN or Supabase Auth login protection for `/manager` and `/owner` portals | Auth / Security | High | Employee No. 1 | `Assigned` | **Start #2.** Gate `/manager` and `/owner` routes behind a `PortalGuard` (`VITE_MANAGER_PIN` / `VITE_OWNER_PIN`), persist session in `sessionStorage`, and add a Lock button. Keep `/` public. |
| **W-005** | Enforce Table QR token validation (`tbl_vdp_01`..`tbl_vdp_12` from `src/data/tablesData.ts`) | Customer Portal | Medium | Employee No. 1 | `Assigned` | **Start #3.** Update `ManagerQrSheet.tsx` to generate `/?table=XX&token=tbl_vdp_XX` and validate both params in `CustomerApp.tsx` so URL tampering cannot spoof another table. |
| **W-004** | Replace `OWNER_BASELINES` mock figures with live Supabase historical date-range queries (`src/apps/OwnerApp.tsx`) | Owner Analytics | High | Employee No. 1 | `In Review` | Implemented locally in `OwnerApp.tsx` (removed `src/data/ownerBaselineData.ts`); verify date-range metrics against live Supabase data. |
| **W-001** | Sync all 68 dish prices & GST rules with official Nexus Vijaya Mall printed menu PDF (`src/data/menuData.ts`) | Menu / Data | High | Employee No. 1 | `Blocked` | **Waiting on official menu PDF from Project Head.** Verify and update every `MENU_ITEMS` price against the official PDF menu; update/remove `MENU_META.priceNote` once rates match production. |
| **W-006** | Persist iD Loyalty Program points balance & redemption in Supabase | Loyalty / Backend | Medium | Employee No. 1 | `In Review` | Implemented locally via `src/services/loyaltyService.ts` & `supabase/migrations/` (`loyalty_members`); verify end-to-end checkout & redemption. |
| **W-007** | Add item out-of-stock (86) toggle and order cancellation flow in Manager Portal | Manager Portal | Medium | Employee No. 1 | `Backlog` | Out-of-stock (86) & price toggle implemented via `MenuManagerView.tsx` & `catalogService.ts`; order cancellation/void flow still remaining. |
| **W-008** | Add customer bill request & UPI/counter payment status before table checkout | Payments / UX | Low | Unassigned | `Backlog` | Allow guests to tap "Request Bill" from `OrderTracker` and display bill/payment status (`Requested` / `Paid`) in Manager `TableFloorView`. |

### Sprint 1 Execution Order for Employee No. 1
1. **`W-003`** → Quick production safety fix (`src/apps/ManagerApp.tsx`)
2. **`W-002`** → Protect `/manager` and `/owner` behind staff PIN (`PortalGuard`)
3. **`W-005`** → Include & verify `tbl_vdp_XX` QR tokens (`ManagerQrSheet.tsx` + `CustomerApp.tsx`)
4. **`W-004`** → Replace hardcoded `OWNER_BASELINES` with live Supabase queries (`OwnerApp.tsx`)
5. **`W-001`** → Unblocked as soon as Project Head provides the printed menu PDF

See [`EMPLOYEE_INSTRUCTIONS.md`](./EMPLOYEE_INSTRUCTIONS.md) for full step-by-step technical instructions and build/push checks.

---

## 4. How Project Head Assigns Tasks to Employee

1. **Assign in `WORKS.md`:** Add a new row (next sequential ID, e.g., `W-009`) or update an existing row's `Assigned To` and set `Status` to `Assigned`.
2. **Optional GitHub Issue:** Open a new Issue on GitHub using the [**Assign Task (Project Head → Employee)**](./.github/ISSUE_TEMPLATE/assign_task.yml) template with the matching `W-XXX` ID and assign the employee's GitHub handle.
3. **Commit & Push:** Commit `WORKS.md` (and `PROJECT_NOTES.md` if architecture/scope changed) and push directly to `origin main` so the employee sees the task immediately on `git pull`.

---

## 5. Employee Push & Handoff Checklist

Every time the employee works on an assigned task:

1. **Pull latest `main`:** `git pull origin main`
2. **Claim task:** Update the task row in `WORKS.md` from `Assigned` → `In Progress`, and commit/push or start a feature branch (`feat/W-XXX-short-name`).
3. **Build & Verify:** Implement the change and verify locally (`npm run build` must succeed cleanly with zero TypeScript/Vite errors).
4. **Update Docs:**
   - Update the task's `Status` in `WORKS.md` (`In Review` or `Done`).
   - Append a dated summary row to the Chronological Update Log in [`PROJECT_NOTES.md`](./PROJECT_NOTES.md).
5. **Commit & Push to GitHub:**
   - Include the Task ID in the commit message (e.g., `feat(W-001): sync official menu PDF prices`).
   - Push to GitHub (`git push origin <branch>` or `git push origin main`). Never commit `.env.local` or `*.tsbuildinfo`.

---

## 6. Completed Works Archive

| ID | Milestone / Work Completed | Commit(s) | Completed Date | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **C-008** | 3-color 2D Surface Map (`Free` / `Order` / `Delivered`) for Manager Portal | *pending push* | `2026-12-17` | Distinct Green (`Free`), Orange (`Order`), and Blue (`Delivered`) table states, clickable filter bar, and direct order transitions on the `A–B–C–D` 2D Surface Map. |
| **C-007** | Interactive A–B–C–D shop floorplan & table booking layout editor | `03381f7` | `2026-12-17` | Exact `A–B 16m, B–C 10m, A–D 7m, ∠A/∠B 90°` (`136 m²`) Manager booking map & layout editor (`ShopFloorCanvas.tsx`, `floorGeometry.ts`, `layoutService.ts`). |
| **C-006** | Supabase PostgreSQL & Realtime sync across all 3 portals | `c00eac7` | `2026-12-17` | Added `place_table_order` RPC, `orders`, `order_items`, `table_sessions` sync & Realtime subscriptions. |
| **C-005** | Unique real food photography for all 68 dishes | `7657b6f` | `2026-12-17` | Added unique `.webp` photos under `public/images/dishes/`. |
| **C-004** | Official iD branding & Customer UX overhaul | `1a6d447`, `0a4be47`, `b81a8ef` | `2026-12-17` | Category-first showcase landing, 2–3 tap ordering, quick filters, official iD logo & favicon. |
| **C-003** | Live operating hours & time-window dish filtering | `1065d72`, `386c863` | `2026-12-16` | Enforced `10:00 AM – 11:00 PM` shop hours, shop-closed popup, hid verbose dish descriptions. |
| **C-002** | Isolated Customer, Manager & Owner portals | `3c5d448` | `2026-12-16` | Separated `/`, `/manager`, and `/owner` workflows with table floor view & analytics dashboard. |
| **C-001** | Initial QR table ordering prototype | `5494fdd` | `2026-12-16` | Initial React + Vite + Tailwind CSS v4 project setup. |
