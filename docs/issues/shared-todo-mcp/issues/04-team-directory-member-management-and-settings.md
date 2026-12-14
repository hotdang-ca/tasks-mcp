# 04: Team Directory, Owner Member Management & Account Settings

**What to build:** Deliver the `/team` directory and **Owner**-only **Member** administration alongside self-service `/settings` across the core service, REST API, and web UI. Every **Member** can view their **Company's** **Member** directory (names and **Roles** only) and manage their own password and MCP API key, while **Owners** exclusively manage **Company** **Members** and **Roles**.

**Blocked by:** 01: Workspace, Core Persistence, Seed & Member Login

**Status:** ready-for-agent

- [ ] All active **Roles** (**Owner**, **Manager**, **User**) can read the **Company** **Member** directory at `/team` and `GET /api/members` (returning names, usernames, and **Roles** only — never password hashes or API keys)
- [ ] **Owners** can create new **Members** (with globally unique active username, initial password, and **Role**), edit any **Member's** name and **Role**, reset any **Member's** password, rotate any **Member's** MCP API key, and soft-delete **Members**
- [ ] System rejects soft-deleting oneself, soft-deleting the last active **Owner**, or demoting the last active **Owner**; soft-deleting a **Member** immediately invalidates their sessions and MCP API key while preserving historical **Task** records
- [ ] **Managers** and **Users** receive `403` on all **Member** administration endpoints and see `/team` in read-only mode
- [ ] `/settings` lets any authenticated **Member** change their own password (verifying current password), view and rotate their own MCP API key, and copy ready-to-use `stdio` and Streamable HTTP MCP client configuration snippets
- [ ] Core Service and Web HTTP API Vitest suites verify **Member** CRUD, **Owner**-only guards, self-delete/last-**Owner** protection, password changes, and API-key rotation
