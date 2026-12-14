# Tasks MCP

A multi-tenant **Company** task management web app with a companion **Model Context Protocol (MCP)** server — built so teams can manage **Tasks** with clear role-based boundaries while letting AI assistants read daily priorities and update work under the exact same permission rules.

## Prerequisites

- **Node.js** `20+` (tested with Node 22)
- **npm** `10+` (workspace uses `npm@11`)

## Local Quickstart

```sh
# 1. Install dependencies across all workspaces
npm install

# 2. Seed the local SQLite database (idempotent; prints generated MCP API keys)
npm run seed

# 3. Start both the Next.js web app (port 3000) and MCP Streamable HTTP server (port 3001)
npm run dev
```

### Useful Workspace Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts both the web app (`http://localhost:3000`) and the MCP Streamable HTTP server (`http://localhost:3001/mcp`) |
| `npm run dev:web` | Starts only the Next.js web app |
| `npm run dev:mcp` | Starts only the standalone MCP Streamable HTTP server |
| `npm run dev:mcp:stdio` | Starts the standalone MCP `stdio` server (requires `TASKS_API_KEY`) |
| `npm run seed` | Idempotently seeds **Acme Corp**, 5 **Members**, 8 **Tasks**, and 1 **Task Share** |
| `npm run seed:reset` | Soft-deletes existing data and re-seeds fresh records with new API keys |
| `npm test` | Runs the full Vitest integration test suite (Core, Web API, MCP `stdio` & Streamable HTTP) |
| `npm run check` | Runs architecture/auth boundary checks and strict TypeScript typechecking |
| `npm run build` | Runs strict TypeScript typechecking across all workspaces and builds the Next.js app for production |

### Environment Variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `TASKS_DB_PATH` | `<repo-root>/data/tasks.db` | Path to the shared SQLite database file |
| `TASKS_TIMEZONE` | Server local timezone | IANA timezone used to evaluate `today` and `overdue` **Tasks** |
| `TASKS_API_KEY` | *(required for `stdio`)* | Personal **Member** API key for the MCP `stdio` entrypoint |
| `MCP_PORT` / `PORT` | `3001` | Port for the standalone MCP Streamable HTTP server |
| `MCP_HOST` | *(optional)* | Bind host for the standalone MCP Streamable HTTP server (omit for dual-stack `localhost` + `127.0.0.1`) |

## Seeded Development Credentials

Running `npm run seed` creates **Acme Corp** with five **Members** (all sharing password `password123`) and prints each **Member's** generated MCP API key:

| Name | Username | Password | Role |
| --- | --- | --- | --- |
| Alice Owner | `alice` | `password123` | **Owner** |
| Bob Manager | `bob` | `password123` | **Manager** |
| Carol Manager | `carol` | `password123` | **Manager** |
| Dave User | `dave` | `password123` | **User** |
| Eve User | `eve` | `password123` | **User** |

You can also view or rotate your personal MCP API key at any time from **Account Settings** (`/settings`).

## Web App URLs

- **Login**: `http://localhost:3000/login`
- **Task Dashboard**: `http://localhost:3000/` (filter by Today, Overdue, All, status, and **Member**; create, edit, share, and soft-delete **Tasks**)
- **Team Directory & Member Management**: `http://localhost:3000/team` (all **Members** can view the directory; **Owners** can create, edit, reset passwords, rotate API keys, and soft-delete **Members**)
- **Account Settings**: `http://localhost:3000/settings` (change password, view/rotate MCP API key, and copy pre-filled MCP client config snippets)
- **JSON REST API**: `http://localhost:3000/api/*` (accepts either the web session cookie or `Authorization: Bearer <api_key>`)

## Connecting MCP Clients

### Option 1: Local `stdio` Client (e.g., Claude Desktop)

Add the following to your MCP client configuration, replacing `<repo-path>` and `<your-api-key>`:

```json
{
  "mcpServers": {
    "tasks-mcp": {
      "command": "npx",
      "args": ["tsx", "<repo-path>/apps/mcp/src/stdio.ts"],
      "env": {
        "TASKS_API_KEY": "<your-api-key>"
      }
    }
  }
}
```

To inspect the `stdio` server interactively with MCP Inspector, pass `-e TASKS_API_KEY="<your-api-key>"` explicitly (Inspector does not forward arbitrary parent shell environment variables):

```sh
npx @modelcontextprotocol/inspector -e TASKS_API_KEY="<your-api-key>" -- npx tsx apps/mcp/src/stdio.ts
```

### Option 2: Remote / Standalone Streamable HTTP Client

Start the Streamable HTTP server (either via `npm run dev` or standalone via `npm run dev:mcp`), which serves `/mcp` on `http://localhost:3001/mcp` by default. Every HTTP request must include `Authorization: Bearer <your-api-key>`:

```json
{
  "mcpServers": {
    "tasks-mcp": {
      "url": "http://localhost:3001/mcp",
      "headers": {
        "Authorization": "Bearer <your-api-key>"
      }
    }
  }
}
```

Unauthenticated, invalid, rotated, or soft-deleted **Member** keys are immediately rejected with HTTP `401`.

## Intent

Teams need lightweight task tracking that respects organizational boundaries without getting in the way of collaboration:

- **Owners** can view, edit, assign, and soft-delete all **Tasks** in their **Company**, and exclusively manage **Members** and **Roles**.
- **Managers** can view other **Managers'** **Tasks**, view/edit/assign/soft-delete **Users'** **Tasks**, and manage their own **Tasks** — with **Owners'** **Tasks** hidden unless shared.
- **Users** can view, edit, and soft-delete their own **Tasks**, with no visibility into other **Members'** **Tasks** unless shared.
- **Explicit Task Shares** override role-based visibility: any **Member** who can edit a **Task** can share it with another **Member** in their **Company**, granting full view and edit access (for example, a **Manager** sharing a **Task** with a **User**).
- **Soft-deletes everywhere**: all entities use `deleted_at` timestamps so history is preserved.

## Architecture & Tech Stack

- **Monorepo**: Strict-mode TypeScript npm workspace (`packages/core`, `apps/web`, `apps/mcp`) sharing Zod schemas, domain types, and a centralized permission engine ([ADR-0001](docs/adr/0001-monorepo-and-db-boundary.md)).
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
