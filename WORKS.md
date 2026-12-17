# Works — Future Tasks & Project Head Assignments

> **Last Updated:** `2026-12-17`  
> **Project:** iD Vadapalani (`Everyday Soulfull · Nexus Vijaya Mall`)  
> **Related Docs:** [`README.md`](./README.md) · [`PROJECT_NOTES.md`](./PROJECT_NOTES.md) · [`AGENTS.md`](./AGENTS.md)

This file acts as the live **Works Tab** for tracking upcoming features, bug fixes, and direct task assignments between the **Project Head** and the **Assigned Employee**. All updates MUST be committed and pushed to GitHub.

---

## 1. Team Roster

| Role | Name | GitHub Handle | Responsibilities |
| :--- | :--- | :--- | :--- |
| **Project Head** | Rithish | `@Rithish-Codecraft` | Defines priorities, assigns `W-XXX` tasks here and via GitHub Issues, reviews PRs/commits, approves releases |
| **Developer / Employee** | *TBD (Update with name)* | *`@github-handle`* | Pulls latest `main`, implements assigned `W-XXX` tasks, updates `WORKS.md` & `PROJECT_NOTES.md`, pushes code to GitHub |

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
| **W-001** | Sync all 68 dish prices & GST rules with official Nexus Vijaya Mall printed menu PDF (`src/data/menuData.ts`) | Menu / Data | High | Employee | `Assigned` | Verify and update every `MENU_ITEMS` price against the official PDF menu; update or remove `MENU_META.priceNote` once rates match production. |
| **W-002** | Add PIN or Supabase Auth login protection for `/manager` and `/owner` portals | Auth / Security | High | Employee | `Assigned` | Gate `/manager` and `/owner` routes behind authentication or a configurable staff PIN so customers scanning QR codes cannot access internal portals. |
| **W-003** | Hide or environment-gate "Clear All Demo Data" & "Add Sample Order" buttons in production (`src/apps/ManagerApp.tsx`) | Manager Portal | High | Employee | `Assigned` | Only show demo reset/seed actions in development (`import.meta.env.DEV`) or behind an explicit admin confirmation/flag so live store data cannot be wiped accidentally. |
| **W-004** | Replace `OWNER_BASELINES` mock figures with live Supabase historical date-range queries (`src/apps/OwnerApp.tsx`) | Owner Analytics | High | Employee | `Backlog` | Query real daily, weekly, and monthly totals from Supabase `orders` & `table_sessions` instead of static baseline numbers in `src/data/ownerBaselineData.ts`. |
| **W-005** | Enforce Table QR token validation (`tbl_vdp_01`..`tbl_vdp_12` from `src/data/tablesData.ts`) | Customer Portal | Medium | Employee | `Backlog` | Include and validate `?table=` + `?token=` URL parameters against `TABLES` so arbitrary URL edits cannot spoof another table's active session. |
| **W-006** | Persist iD Loyalty Program points balance & redemption in Supabase | Loyalty / Backend | Medium | Employee | `Backlog` | Create loyalty ledger table/queries keyed by customer 10-digit mobile number; enforce `> ₹100` rule and display earned/redeemable points at checkout. |
| **W-007** | Add item out-of-stock (86) toggle and order cancellation flow in Manager Portal | Manager Portal | Medium | Employee | `Backlog` | Allow manager to mark dishes unavailable in real time (reflected immediately on Customer Portal) and void/cancel orders with a reason. |
| **W-008** | Add customer bill request & UPI/counter payment status before table checkout | Payments / UX | Low | Unassigned | `Backlog` | Allow guests to tap "Request Bill" from `OrderTracker` and display bill/payment status (`Requested` / `Paid`) in Manager `TableFloorView`. |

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
| **C-006** | Supabase PostgreSQL & Realtime sync across all 3 portals | `c00eac7` | `2026-12-17` | Added `place_table_order` RPC, `orders`, `order_items`, `table_sessions` sync & Realtime subscriptions. |
| **C-005** | Unique real food photography for all 68 dishes | `7657b6f` | `2026-12-17` | Added unique `.webp` photos under `public/images/dishes/`. |
| **C-004** | Official iD branding & Customer UX overhaul | `1a6d447`, `0a4be47`, `b81a8ef` | `2026-12-17` | Category-first showcase landing, 2–3 tap ordering, quick filters, official iD logo & favicon. |
| **C-003** | Live operating hours & time-window dish filtering | `1065d72`, `386c863` | `2026-12-16` | Enforced `10:00 AM – 11:00 PM` shop hours, shop-closed popup, hid verbose dish descriptions. |
| **C-002** | Isolated Customer, Manager & Owner portals | `3c5d448` | `2026-12-16` | Separated `/`, `/manager`, and `/owner` workflows with table floor view & analytics dashboard. |
| **C-001** | Initial QR table ordering prototype | `5494fdd` | `2026-12-16` | Initial React + Vite + Tailwind CSS v4 project setup. |
