# 01: Workspace, Core Persistence, Seed & Member Login

**What to build:** Stand up the strict-mode TypeScript workspace (core package, Next.js web app with Tailwind CSS, and MCP server package skeleton), the SQLite (WAL mode) Drizzle schema behind a dialect-agnostic repository boundary with soft-delete (`deleted_at`) on all entities, the idempotent seed script (1 **Company**, 5 **Members** across all three **Roles**, 8 relative-date **Tasks**, and at least one **Task Share**, with `--reset` support and printed dev credentials/API keys), scrypt password & session/API-key authentication, and the `/login` web page plus auth API endpoints so a seeded **Member** can sign in with username/password, verify their session, and sign out.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Strict TypeScript pnpm workspace builds cleanly with shared Zod schemas and domain types exported from the core package
- [ ] SQLite database initializes with WAL mode and `busy_timeout`, storing **Companies**, **Members**, sessions, **Tasks**, and **Task Shares** with text UUIDs, ISO-8601 timestamps, nullable `YYYY-MM-DD` due dates, and nullable `deleted_at` soft-delete timestamps behind repository interfaces
- [ ] Seed script is idempotent, supports `--reset`, creates 1 **Company**, 5 **Members** (1 **Owner**, 2 **Managers**, 2 **Users**), 8 realistic **Tasks** (today, overdue, and completed using dates relative to the current date), and at least 1 **Task Share**, and prints dev usernames, passwords, and MCP API keys
- [ ] A **Member** can sign in at `/login` with username and password (receiving an HTTP-only `SameSite=Lax` session cookie), view their authenticated identity via the auth API, and sign out (soft-deleting the session)
- [ ] Authenticated API endpoints accept both the web session cookie and `Authorization: Bearer <api_key>`, and reject invalid credentials or soft-deleted **Members** with `401`
- [ ] Vitest integration tests against a real in-memory SQLite database verify seeding, password hashing/verification, session login/logout, bearer API-key auth, and soft-deleted **Member** rejection
