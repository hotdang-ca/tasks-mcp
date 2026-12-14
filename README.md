# Tasks MCP

A multi-tenant **Company** task management web app with a companion **Model Context Protocol (MCP)** server — built so teams can manage **Tasks** with clear role-based boundaries while letting AI assistants read daily priorities and update work under the exact same permission rules.

## Intent

Teams need lightweight task tracking that respects organizational boundaries without getting in the way of collaboration:

- **Owners** can view, edit, assign, and soft-delete all **Tasks** in their **Company**, and exclusively manage **Members** and **Roles**.
- **Managers** can view other **Managers'** **Tasks**, view/edit/assign/soft-delete **Users'** **Tasks**, and manage their own **Tasks** — with **Owners'** **Tasks** hidden unless shared.
- **Users** can view, edit, and soft-delete their own **Tasks**, with no visibility into other **Members'** **Tasks** unless shared.
- **Explicit Task Shares** override role-based visibility: any **Member** who can edit a **Task** can share it with another **Member** in their **Company**, granting full view and edit access (for example, a **Manager** sharing a **Task** with a **User**).
- **Soft-deletes everywhere**: all entities use `deleted_at` timestamps so history is preserved.

## Architecture & Tech Stack

- **Monorepo**: Strict-mode TypeScript pnpm workspace (`packages/core`, `apps/web`, `apps/mcp`) sharing Zod schemas, domain types, and a centralized permission engine ([ADR-0001](docs/adr/0001-monorepo-and-db-boundary.md)).
- **Database**: SQLite (WAL mode) via Drizzle ORM behind a dialect-agnostic repository boundary with text UUIDs and ISO-8601 timestamps, structured for a clean migration to PostgreSQL later.
- **Web App**: Next.js (App Router) + Tailwind CSS with responsive desktop and mobile web views (`/login`, `/`, `/team`, `/settings`) backed by a JSON REST API (`/api/*`) supporting both HTTP-only session cookies and `Authorization: Bearer <api_key>` for a future native mobile app.
- **MCP Server**: Standalone Node server using `@modelcontextprotocol/sdk` supporting both `stdio` (local clients via `TASKS_API_KEY`) and Streamable HTTP (`Authorization: Bearer <api_key>`) ([ADR-0002](docs/adr/0002-standalone-mcp-server.md)).

### MCP Primitives

- **Resources**
  - `todo://company/today` — today's **Tasks** (including completed **Tasks** due today) and overdue **Tasks**, grouped by **Member** and filtered by caller visibility.
  - `todo://company/members` — active **Company** **Members** and their **Roles** for LLM context.
- **Tools** (strict Zod validation + LLM-friendly error messages)
  - `add_task` (`title`, `assignee_name`, `due_date`, `priority`)
  - `complete_task` (`task_id`)
  - `reassign_task` (`task_id`, `new_assignee_name`)
  - `get_tasks_by_member` (`member_name`, `status_filter`)
- **Prompts**
  - `morning_briefing` — fetches `todo://company/today` and guides the LLM to produce a concise, encouraging daily summary grouped by person, highlighting overdue and high-priority **Tasks**.

## Special Feature: Audible Ticket-Completion Ding 🔔

Because this project is built with AI coding agents working through vertical-slice tickets, [AGENTS.md](AGENTS.md) instructs agents to play an audible bell ding whenever they finish implementing and verifying a ticket:

```sh
afplay docs/agents/linhmitto-bellding-254774.mp3
```

That way you can let an agent work in the background and hear a crisp *ding* the moment a ticket lands green. (Requires macOS `afplay`; if running in a sandboxed terminal, approve `afplay` once with "Always allow" so future dings play uninterrupted.)

## Project Docs

- [GLOSSARY.md](GLOSSARY.md) — canonical domain terminology
- [AGENTS.md](AGENTS.md) — agent workflow conventions and ticket-completion ding
- [Specification](docs/issues/shared-todo-mcp/spec.md) — full feature spec, user stories, and testing seams
- [Implementation Tickets](docs/issues/shared-todo-mcp/issues/) — 6 vertical-slice tickets ready for implementation
- [ADRs](docs/adr/) — architectural decision records
