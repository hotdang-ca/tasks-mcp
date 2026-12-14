# Shared Task Management Web App & MCP Server

Status: ready-for-agent

## Problem Statement

Teams need a simple, shared way to track **Tasks** across a **Company** with clear accountability and privacy boundaries: **Owners** need full oversight, **Managers** need to coordinate **Users** and stay aware of peer **Managers**, and **Users** need a focused workspace without seeing everyone else's **Tasks** unless explicitly collaborated on. At the same time, **Members** increasingly work alongside AI assistants and need to review daily priorities, check overdue work, and create, complete, or reassign **Tasks** directly through the Model Context Protocol (MCP) without bypassing their **Company's** permission rules.

## Solution

Build a multi-tenant **Company** task management system consisting of a shared TypeScript core, a responsive Next.js web dashboard (with desktop and mobile web support, backed by a mobile-ready JSON API), and a standalone MCP server supporting both `stdio` and Streamable HTTP transports. Every **Member** authenticates with a username and password on the web and with a personal API key on MCP. Role-based visibility and editing (**Owner**, **Manager**, **User**) are enforced consistently across both interfaces, with explicit **Task Shares** allowing any editor to grant another **Member** view and edit access to a **Task** regardless of **Role**. All entities use soft-delete so history is preserved, and the SQLite + Drizzle persistence layer is isolated behind a dialect-agnostic repository boundary for a future PostgreSQL migration.

## User Stories

### Authentication & Account Security

1. As a **Member**, I want to sign in to the web app with my username and password, so that I can securely access my **Company's** **Tasks**.
2. As a **Member**, I want my web session stored in an HTTP-only cookie, so that my credentials are protected from client-side script access.
3. As a **Member**, I want to sign out of the web app, so that others sharing my device cannot access my **Tasks**.
4. As a **Member**, I want to change my own password from my account settings, so that I can keep my credentials secure.
5. As a **Member**, I want to view and rotate my own MCP API key from my account settings, so that I can connect AI clients or revoke a leaked key without needing an **Owner**.
6. As a **Member**, I want ready-to-copy MCP client configuration snippets for both `stdio` and Streamable HTTP in my account settings, so that I can connect local or remote MCP clients quickly.
7. As a future native mobile client, I want the web app's JSON API endpoints to accept `Authorization: Bearer <api_key>` in addition to web session cookies, so that mobile apps can reuse the same API surface.
8. As a soft-deleted **Member**, I want my web login, active sessions, and MCP API key to be immediately rejected, so that removed **Members** cannot access **Company** data.

### Multi-Tenant Isolation & Member Management

9. As a **Member** of a **Company**, I want all **Task**, **Member**, and **Task Share** queries strictly scoped to my **Company**, so that data from other **Companies** is never visible or modifiable.
10. As any **Member** (**Owner**, **Manager**, or **User**), I want to view my **Company's** **Member** directory (names and **Roles** only, excluding credentials and API keys), so that I know who is on my team and who I can share **Tasks** with.
11. As an **Owner**, I want to create new **Members** in my **Company** with a name, globally unique username, initial password, and **Role**, so that I can onboard teammates.
12. As an **Owner**, I want to edit any **Member's** name and **Role**, so that I can promote, demote, or update team records.
13. As an **Owner**, I want to reset another **Member's** password, so that I can help locked-out teammates regain access.
14. As an **Owner**, I want to rotate any **Member's** MCP API key, so that I can revoke compromised keys across the **Company**.
15. As an **Owner**, I want to soft-delete a **Member** when they leave the **Company**, so that they lose access while historical **Task** records remain intact.
16. As an **Owner**, I want the system to prevent me from soft-deleting myself or the last active **Owner** (or demoting the last active **Owner**), so that the **Company** can never be locked out of administration.
17. As a **Manager** or **User**, I want all **Member** management mutations (create, edit, password reset, rotate another **Member's** key, soft-delete) to be rejected with an authorization error, so that only **Owners** control **Company** membership and **Roles**.

### Role-Based Visibility, Editing, Assignment & Soft-Deletion

18. As an **Owner**, I want to view, edit, assign, reassign, and soft-delete any **Task** in my **Company**, so that I have complete oversight of team work.
19. As a **Manager**, I want to view **Tasks** assigned to other **Managers**, so that I can coordinate across management without accidentally altering their work.
20. As a **Manager**, I want to view, edit, assign, reassign, and soft-delete **Tasks** assigned to **Users**, so that I can direct my team's work.
21. As a **Manager**, I want to view and edit my own **Tasks** (assigned to me or created by me) and soft-delete **Tasks** I created, so that I can manage my own workload.
22. As a **Manager**, I want **Owners'** **Tasks** to be hidden from me unless explicitly shared via a **Task Share**, so that leadership **Tasks** remain private.
23. As a **Manager**, I want to be prevented from assigning or reassigning **Tasks** to an **Owner** or to another **Manager**, so that assignment respects **Role** boundaries.
24. As a **User**, I want to view and edit my own **Tasks** (assigned to me or created by me) and soft-delete **Tasks** I created, so that I can track and complete my work.
25. As a **User**, I want to have no visibility into other **Members'** **Tasks** unless granted via a **Task Share**, so that teammates' private **Tasks** remain confidential.
26. As a **User**, I want to be restricted to creating **Tasks** assigned only to myself and prevented from reassigning **Tasks** to other **Members**, so that I cannot push work onto others.
27. As the creator of a **Task**, I want to retain view and edit access to any **Task** I created even when assigned to another **Member**, so that I can follow up on work I initiated.
28. As an authorized **Member**, I want deleting a **Task** to perform a soft-delete rather than a hard delete, so that deleted **Tasks** disappear from active views and MCP outputs without destroying database history.

### Explicit Task Sharing

29. As any **Member** who can edit a **Task**, I want to share that **Task** with any other active **Member** in my **Company** via a **Task Share**, so that we can collaborate regardless of **Role** visibility rules.
30. As a **Member** who receives a **Task Share**, I want full view and edit access to the shared **Task** (for example, a **Manager** sharing a **Task** with a **User**, or an **Owner** sharing a **Task** with a **Manager**), so that both parties can update status and details.
31. As any **Member** who can edit a **Task**, I want to see who the **Task** is currently shared with and revoke (soft-delete) any **Task Share**, so that I can end collaboration when it is no longer needed.
32. As a **Member**, I want **Tasks** shared with me to appear in my dashboard and in MCP resources/tools where applicable, clearly indicating that they are shared, so that I never miss collaborative work.

### Web Dashboard & Mobile-Responsive Experience

33. As a **Member**, I want a responsive **Company** dashboard that works cleanly on both desktop and mobile browsers, so that I can manage **Tasks** from any device.
34. As a **Member**, I want to filter my visible **Tasks** by Today, Overdue, All, status (`pending`, `in_progress`, `completed`), and **Member**, so that I can quickly focus on what matters.
35. As a **Member**, I want to create a new **Task** with title, optional description, assignee (filtered to **Members** my **Role** is allowed to assign to), priority (`low`, `medium`, `high`), and optional calendar due date, so that all work is captured cleanly.
36. As a **Member**, I want to toggle a **Task's** status quickly from the list view, so that completing work takes a single click or tap.
37. As a **Member**, I want to open a **Task** detail drawer or modal to edit its title, description, status, priority, due date, assignee, **Task Shares**, or soft-delete it (with controls enabled or disabled according to my permissions), so that I have full control over editable **Tasks** and a clear read-only view for view-only **Tasks**.

### MCP Server (Resources, Tools & Prompts)

38. As a **Member** using a local AI client (such as Claude Desktop), I want to connect to the MCP server over `stdio` authenticated with my personal API key via an environment variable, so that my assistant acts strictly with my permissions.
39. As a **Member** using a remote AI client, I want to connect to the standalone MCP server over Streamable HTTP authenticated with `Authorization: Bearer <api_key>`, so that remote deployments enforce per-**Member** permissions.
40. As an AI client, I want to read `todo://company/today` to get today's **Tasks** (including completed **Tasks** due today) and overdue **Tasks** (non-completed **Tasks** with due date before today), grouped by assignee **Member**, filtered by the caller's visibility rules, and omitting **Members** with no visible **Tasks** in either bucket, so that I can accurately summarize the day.
41. As an AI client, I want to read `todo://company/members` to get all active **Members** in the caller's **Company** along with their **Roles** (never exposing credentials or API keys), so that I understand **Company** context.
42. As an AI client, I want to call `add_task` with title, assignee name, optional due date, and priority, so that I can create **Tasks** on behalf of the authenticated **Member** subject to their **Role** assignment ceiling.
43. As an AI client, I want to call `complete_task` with a **Task** identifier, so that I can mark any editable **Task** as `completed`.
44. As an AI client, I want to call `reassign_task` with a **Task** identifier and new assignee name, so that I can transfer a **Task** when the caller has edit and assignment permission.
45. As an AI client, I want to call `get_tasks_by_member` with a **Member** name (matched case-insensitively) and optional status filter, returning only **Tasks** visible to the caller (including via **Task Share**) with a helpful note if none are visible, so that I can inspect a teammate's workload safely.
46. As an AI client, I want strict Zod input validation and LLM-friendly error messages across all MCP tools — including listing valid active **Company** **Member** names when an unknown assignee or **Member** name is provided, and explaining permission denials clearly — so that I can self-correct without confusing the user.
47. As an AI client, I want to invoke the `morning_briefing` prompt, which embeds the caller's `todo://company/today` data and instructs the LLM to produce a concise, encouraging daily summary grouped by person highlighting overdue and high-priority **Tasks**, so that **Members** get an actionable daily briefing.

### Local Development & Seeding

48. As a developer, I want an idempotent database seed script (with a `--reset` option) that creates 1 sample **Company**, 5 **Members** (1 **Owner**, 2 **Managers**, 2 **Users**), and 8 realistic **Tasks** (including today's **Tasks**, overdue **Tasks**, completed **Tasks**, and at least one **Task Share**) using dates computed relative to the current date, and prints the seeded dev usernames, passwords, and MCP API keys, so that I can immediately explore and test every **Role** and MCP feature locally.

## Implementation Decisions

### Monorepo & Architecture (ADR-0001, ADR-0002)

- Organize the repository as a strict-mode TypeScript npm workspace with three packages:
  - **Core package**: Drizzle ORM SQLite schema, database connection (WAL mode), dialect-agnostic repository layer, Zod validation schemas, password/API-key auth utilities, domain permission engine, service layer, and database seed runner.
  - **Web app**: Next.js (App Router) with Tailwind CSS serving both the responsive UI (`/login`, `/`, `/team`, `/settings`) and the JSON REST API (`/api/*`).
  - **MCP server**: Standalone Node process built with `@modelcontextprotocol/sdk` supporting two entrypoints — `stdio` and Streamable HTTP (default port `3001`, endpoint `/mcp`) — sharing the core package and the same SQLite database file as the web app.
- Isolate all Drizzle SQLite queries behind repository modules in the core package, using text UUID primary keys, ISO-8601 UTC timestamps, nullable `YYYY-MM-DD` calendar due dates, and nullable `deleted_at` soft-delete timestamps across all entities so a future migration to PostgreSQL only swaps the Drizzle schema dialect and driver adapter.

### Relational Data Model

- **Companies**: `id`, `name`, `created_at`, `created_by`, `deleted_at`.
- **Members** (persisted in `users` table per original spec, mapped to the **Member** domain concept): `id`, `company_id`, `name`, `username` (globally unique among active records), `password_hash` (scrypt), `role` (`'owner' | 'manager' | 'user'`), `api_key` (unique random token), `created_at`, `created_by`, `deleted_at`.
- **Sessions** (web auth): `id`, `user_id`, `token_hash`, `expires_at`, `created_at`, `deleted_at` (soft-deleted on logout).
- **Tasks**: `id`, `company_id`, `title`, `description` (nullable), `assigned_id` (required FK to **Member**), `created_by_id` (FK to **Member**), `status` (`'pending' | 'in_progress' | 'completed'`), `priority` (`'low' | 'medium' | 'high'`), `due_date` (nullable `YYYY-MM-DD`), `created_at`, `created_by`, `deleted_at`.
- **Task Shares**: `id`, `task_id`, `shared_with_id` (FK to **Member**), `shared_by_id` (FK to **Member**), `created_at`, `deleted_at`.
- Every query filters `deleted_at IS NULL` and scopes by the authenticated **Member's** `company_id`.

### Permission & Visibility Engine

- Centralize all authorization decisions in a pure, deterministic permission module inside the core package, shared by both the web API and the MCP server:
  - **View Task**: allowed if the caller is an **Owner**; or is the **Task's** assignee or creator; or has an active **Task Share** on the **Task**; or is a **Manager** and the assignee's **Role** is **Manager** or **User**.
  - **Edit Task** (update fields, change status, share/unshare): allowed if the caller is an **Owner**; or is the **Task's** assignee or creator; or has an active **Task Share** on the **Task**; or is a **Manager** and the assignee's **Role** is **User**. (A **Manager** can view another **Manager's** **Task**, but cannot edit it unless they created it or hold a **Task Share**.)
  - **Assign / Reassign Target**: **Owner** may assign to any active **Member** in the **Company**; **Manager** may assign only to themselves or any active **User**; **User** may assign only to themselves (and therefore cannot reassign a **Task** to another **Member**). Reassignment also requires edit permission on the **Task**.
  - **Soft-Delete Task**: allowed for the **Task's** creator, an **Owner**, or a **Manager** when the assignee's **Role** is **User**.
  - **Manage Members**: **Owner** only. Guard against soft-deleting oneself, soft-deleting the last active **Owner**, or demoting the last active **Owner**.
  - **View Member Directory**: allowed for all active **Roles** within the same **Company** (returns `id`, `name`, `username`, `role` only).

### Date & Timezone Handling

- Store `due_date` as a calendar date string (`YYYY-MM-DD`, nullable) with no time-of-day component.
- Evaluate "today" and "overdue" against a configurable timezone (environment variable, defaulting to the server's local timezone) via an injectable date provider so tests are deterministic.
- In `todo://company/today`:
  - `today` bucket includes all visible **Tasks** with `due_date == today` (including `completed` **Tasks**).
  - `overdue` bucket includes all visible non-completed (`pending` | `in_progress`) **Tasks** with `due_date < today`.
  - Future and undated **Tasks** are excluded.
  - Results are grouped by assignee **Member**, omitting **Members** who have no visible **Tasks** in either bucket.

### Authentication & API Contracts

- Web login sets an HTTP-only, `SameSite=Lax` session cookie backed by the `sessions` table.
- All `/api/*` endpoints (except login) accept either the session cookie or `Authorization: Bearer <api_key>`, resolving to the same authenticated **Member** context.
- REST endpoints cover: auth (`login`, `logout`, `me`, `change-password`, `rotate-api-key`), tasks (`list`, `create`, `get`, `update`, `soft-delete`), task shares (`list`, `create`, `revoke`), and members (`list`, `create`, `update`, `reset-password`, `rotate-api-key`, `soft-delete`).
- MCP `stdio` reads the caller's API key from an environment variable (`TASKS_API_KEY`) and fails fast with a clear message if missing or invalid.
- MCP Streamable HTTP validates `Authorization: Bearer <api_key>` on each request/session, rejecting missing, invalid, or soft-deleted **Members'** keys with HTTP `401`.

### MCP Primitives Contract

- **Resources**:
  - `todo://company/today` — JSON payload containing `date`, `timezone`, and `members` (each with `id`, `name`, `role`, `today`, `overdue`).
  - `todo://company/members` — JSON payload containing `company` and active `members` (`id`, `name`, `role`).
- **Tools** (strict Zod schemas, LLM-friendly `isError: true` responses on validation/lookup/permission failures):
  - `add_task(title, assignee_name, description?, due_date?, priority?)` — defaults `priority` to `'medium'`; resolves `assignee_name` case-insensitively and lists valid active **Member** names on mismatch.
  - `complete_task(task_id)` — marks an editable **Task** `completed`.
  - `update_task(task_id, status?, description?, append_description?)` — updates an editable **Task's** status (`pending`, `in_progress`, `completed`) and/or replaces or appends to its description.
  - `share_task(task_id, member_name)` — shares an editable **Task** with another active **Company** **Member** (matched case-insensitively, listing valid names on mismatch), granting view and edit access via a **Task Share**.
  - `reassign_task(task_id, new_assignee_name)` — transfers an editable **Task** subject to the caller's assignment ceiling; lists valid **Member** names on mismatch.
  - `get_tasks_by_member(member_name, status_filter?)` — resolves `member_name` case-insensitively (listing valid names on mismatch), returns visible **Tasks** (including shared **Tasks**), and includes an explanatory note when visibility rules hide **Tasks** or no visible **Tasks** match.
- **Prompts**:
  - `morning_briefing` — loads the caller's `todo://company/today` snapshot and returns a prompt instructing the LLM to generate a concise, encouraging daily summary grouped by person, highlighting overdue and high-priority **Tasks**.

## Testing Decisions

- **What makes a good test**: Tests verify external behavior through public interfaces against a real in-memory SQLite database — never mocking Drizzle queries, repositories, or permission internals, and never asserting on private implementation details. Only the current-date clock is injected so `today` and `overdue` behavior is deterministic.
- **Seam 1 — Core Service Seam**: Comprehensive Vitest integration suite against an in-memory SQLite database covering the full **Role** visibility/edit/assign/soft-delete matrix (**Owner**, **Manager**, **User**), creator retention, **Task Share** grant and revoke overrides, cross-**Company** tenant isolation, soft-delete filtering on all entities, **Member** management guards (self-delete, last-**Owner** protection), authentication (scrypt password verification, session lifecycle, API key rotation, soft-deleted **Member** rejection), and idempotent seeding.
- **Seam 2 — MCP Protocol Seam**: Vitest integration suite using `@modelcontextprotocol/sdk`'s in-memory client/server transport (plus a Streamable HTTP smoke test with `Authorization: Bearer <api_key>`) covering both Resources, all 4 Tools, the `morning_briefing` Prompt, Zod validation failures, unknown **Member** name suggestions, and permission denials across all three **Roles**.
- **Seam 3 — Web HTTP API Seam**: Vitest integration suite invoking the `/api/*` handlers against the real in-memory SQLite database to verify session cookie auth, bearer API-key auth, HTTP status codes (`400`/`401`/`403`/`404`), and JSON contracts. Brittle UI component unit tests are omitted in favor of strict TypeScript typechecking and Next.js production build verification.
- **Prior art**: Greenfield repository — this test suite establishes the project's testing conventions using Vitest and a shared in-memory SQLite fixture helper.

## Out of Scope

- Self-serve **Company** signup or multi-**Company** membership for a single **Member**.
- Native iOS/Android mobile applications (only the responsive mobile web UI and bearer-token-ready JSON API are built in v1).
- Live PostgreSQL deployment and migrations (only the dialect-agnostic repository boundary and portable column types are built in v1).
- Revoking **Task Shares**, editing due dates/titles/priorities, and soft-deleting **Tasks** remain web-app-only in v1.
- View-only **Task Share** tiers (all **Task Shares** grant view + edit in v1).
- Unassigned **Tasks**, subtasks, comments, file attachments, email notifications, or real-time WebSocket push updates.
- Hard-deleting any entity or UI for restoring soft-deleted records.

## Further Notes

- Domain terminology is governed by `GLOSSARY.md` at the repository root.
- Architectural trade-offs are recorded in `docs/adr/0001-monorepo-and-db-boundary.md` and `docs/adr/0002-standalone-mcp-server.md`.
- Because both the Next.js web app and the standalone MCP server access the same SQLite database file during local development, SQLite WAL mode and a reasonable `busy_timeout` should be enabled on connection initialization to prevent write-lock contention.
