# 02: Task Dashboard, Role-Based Visibility & Task CRUD

**What to build:** Deliver the complete **Task** lifecycle end-to-end across the core permission/service layer, JSON REST endpoints under `/api/tasks/*`, and the responsive `/` Dashboard (desktop and mobile web). **Members** can view, filter, create, quick-complete, edit, reassign, and soft-delete **Tasks** strictly within their **Company** and **Role** boundaries (**Owner**, **Manager**, **User**), with creator retention enforced everywhere.

**Blocked by:** 01: Workspace, Core Persistence, Seed & Member Login

**Status:** ready-for-agent

- [ ] Centralized permission engine enforces **Owner** (view/edit/assign/soft-delete all **Company** **Tasks**), **Manager** (view other **Managers'** **Tasks**, view/edit/assign/soft-delete **Users'** **Tasks**, no visibility into **Owners'** **Tasks**, assign only to self or **Users**), **User** (view/edit/assign/soft-delete own **Tasks** only, cannot reassign to others), and creator retention (creator always retains view/edit access)
- [ ] Every **Task** requires an assignee; all queries enforce strict `company_id` multi-tenant isolation and filter out soft-deleted **Tasks**
- [ ] `/api/tasks` and `/api/tasks/:id` endpoints support listing (with Today, Overdue, status, and **Member** filters), creating, reading, updating, reassigning, and soft-deleting **Tasks** using either session cookie or bearer API-key auth, returning appropriate `400`/`401`/`403`/`404` responses
- [ ] Responsive `/` Dashboard displays visible **Tasks** with Today / Overdue / All / Status / **Member** filters, one-click status toggle, create **Task** modal (assignee dropdown restricted to allowed targets), and **Task** detail drawer/modal with editable controls gated by the caller's permissions
- [ ] Core Service and Web HTTP API Vitest suites verify the full **Role** visibility/edit/assign/soft-delete matrix, creator retention, multi-tenant isolation, soft-delete exclusion, and deterministic `today`/`overdue` date calculations via an injectable clock
