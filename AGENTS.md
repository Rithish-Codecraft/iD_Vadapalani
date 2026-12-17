# Always-On Project Documentation & GitHub Sync Rules

These rules apply automatically to every task in `Nexus mall - iD-Vadaplalani` (`Rithish-Codecraft/iD_Vadapalani`).

## 1. Always Update `PROJECT_NOTES.md`
- Whenever code, routes, menu items, pricing, Supabase schema/RPCs, or deployment configurations change:
  - Update the relevant architecture/decision sections in `PROJECT_NOTES.md` and bump the `Last Updated` date.
  - Append a dated row to **Section 5: Chronological Update Log** summarizing what changed and why.

## 2. Always Update `WORKS.md` (Works Tab)
- Whenever the Project Head asks to add a future task, assign work to the employee, change priority, or update scope:
  - Add or update the corresponding `W-XXX` row in `WORKS.md` with clear **Area**, **Priority**, **Assigned To**, **Status**, and **Acceptance Criteria / Notes**.
- Whenever a task is started or completed:
  - Update its `Status` (`In Progress` → `In Review` → `Done`) and move completed milestones to **Completed Works Archive** when finalized.

## 3. Keep `README.md` Accurate
- Update `README.md` whenever high-level portal capabilities, build scripts, environment variables, or team roster details change.

## 4. Always Commit & Push Changes to GitHub
- After verifying changes (`npm run build` for any code or config edits) and updating `PROJECT_NOTES.md` / `WORKS.md`:
  - Stage only intentional source and documentation files.
  - Commit with a clear, descriptive message (reference the Task ID when applicable, e.g. `feat(W-001): ...` or `docs: assign W-009 in WORKS.md`).
  - Push changes directly to GitHub (`origin main` or the active branch) unless the user explicitly instructs not to push.

## 5. Security & Hygiene
- **Never** commit `.env.local`, `.env*.local`, Supabase keys, or credentials.
- **Never** commit generated build outputs or caches (`dist/`, `node_modules/`, `data/store.json`, `*.tsbuildinfo`).
