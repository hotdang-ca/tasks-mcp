# 03: Explicit Task Sharing

**What to build:** Enable explicit **Task Shares** end-to-end across the core permission/service layer, `/api/tasks/:id/shares` endpoints, and the **Task** detail drawer on the dashboard. Any **Member** who can edit a **Task** can share it with any other active **Member** in the same **Company** (granting full view and edit access regardless of **Role** visibility restrictions) and revoke (soft-delete) a **Task Share** at any time.

**Blocked by:** 02: Task Dashboard, Role-Based Visibility & Task CRUD

**Status:** ready-for-agent

- [ ] Any **Member** with edit permission on a **Task** can create a **Task Share** for another active **Member** in the same **Company** (idempotent if already actively shared) and revoke (soft-delete) an existing **Task Share**
- [ ] A **Member** with view-only access (e.g., a **Manager** viewing another **Manager's** **Task**) or no access cannot create or revoke **Task Shares**
- [ ] Holding an active **Task Share** overrides **Role**-based visibility and grants full view and edit access (including a **User** editing a **Manager's** or **Owner's** shared **Task**, and a **Manager** editing an **Owner's** shared **Task**), while revoking the **Task Share** immediately removes access
- [ ] **Task** detail drawer displays active **Task Shares**, lets editors add or revoke shares via a **Company** **Member** picker, and badges shared **Tasks** clearly on the recipient's dashboard
- [ ] Core Service and Web HTTP API Vitest suites verify **Task Share** grant, edit override, revoke, cross-**Company** share rejection, and unauthorized share attempt rejection
