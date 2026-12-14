# Tasks MCP

A multi-tenant **Company** task management web app with a companion **Model Context Protocol (MCP)** server — built so teams can manage **Tasks** with clear role-based boundaries while letting AI assistants read daily priorities and update work under the exact same permission rules.

## Prerequisites

- **Local development**: Node.js `20+` (tested with Node 22) and npm `10+`
- **Container deployment**: Docker & Docker Compose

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
| `npm run start` | Production entrypoint (`scripts/start.mjs`; supports `TASKS_MODE=all\|web\|mcp` and `AUTO_SEED=true`) |
| `npm run seed` | Idempotently seeds **Acme Corp**, 5 **Members**, 8 **Tasks**, and 1 **Task Share** |
| `npm run seed:reset` | Soft-deletes existing data and re-seeds fresh records with new API keys |
| `npm test` | Runs the full Vitest integration test suite (Core, Web API, MCP `stdio` & Streamable HTTP) |
| `npm run check` | Runs architecture/auth boundary checks and strict TypeScript typechecking |
| `npm run build` | Runs strict TypeScript typechecking across all workspaces and builds the Next.js app for production |

### Environment Variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `TASKS_DB_PATH` | `<repo-root>/data/tasks.db` | Path to the shared SQLite database file (Docker sets `/data/tasks.db`) |
| `TASKS_TIMEZONE` | Server local timezone | IANA timezone used to evaluate `today` and `overdue` **Tasks** |
| `TASKS_API_KEY` | *(required for `stdio`)* | Personal **Member** API key for the MCP `stdio` entrypoint |
| `MCP_PORT` / `PORT` | `3001` (`3000` for web) | Port for the standalone MCP Streamable HTTP server |
| `MCP_HOST` | *(optional)* | Bind host for the standalone MCP Streamable HTTP server (omit for dual-stack `localhost` + `127.0.0.1`) |
| `MCP_PUBLIC_URL` | `http://localhost:3001/mcp` | Public Streamable HTTP MCP URL displayed in **Account Settings** (`/settings`) snippets |
| `AUTO_SEED` | `false` | When `true`, `npm run start` idempotently seeds **Acme Corp** on container startup |
| `TASKS_MODE` | `all` | Controls which services `npm run start` launches: `all`, `web`, or `mcp` |

## Seeded Development & Demo Credentials

Running `npm run seed` (or starting Docker with `AUTO_SEED=true`) creates **Acme Corp** with five **Members** (all sharing password `password123`) and prints each **Member's** generated MCP API key:

| Name | Username | Password | Role |
| --- | --- | --- | --- |
| Alice Owner | `alice` | `password123` | **Owner** |
| Bob Manager | `bob` | `password123` | **Manager** |
| Carol Manager | `carol` | `password123` | **Manager** |
| Dave User | `dave` | `password123` | **User** |
| Eve User | `eve` | `password123` | **User** |

## User Guide

### Web App Pages

- **Login (`/login`)**: Sign in with your username and password (sets an HTTP-only session cookie).
- **Task Dashboard (`/`)**: Filter visible **Tasks** by **Today**, **Overdue**, **All**, status (`pending`, `in_progress`, `completed`), or **Member**. Create **Tasks**, toggle completion inline, or open any **Task** to edit details, reassign, manage **Task Shares**, or soft-delete.
- **Team Directory (`/team`)**: View all active **Members** in your **Company**. **Owners** can also create **Members**, edit names/roles, reset passwords, rotate API keys, and soft-delete **Members**.
- **Account Settings (`/settings`)**: Change your password, reveal or rotate your personal MCP API key, and copy ready-to-paste `stdio` and Streamable HTTP MCP client configurations.
- **JSON REST API (`/api/*`)**: Accepts either the web session cookie or `Authorization: Bearer <api_key>`.

### Connecting an AI Assistant (MCP)

#### Option 1: Remote / Hosted Streamable HTTP (Recommended for Deployed Instances)

Sign in to the web app, open **Account Settings (`/settings`)**, and copy the **Remote MCP Client (Streamable HTTP)** JSON snippet. It looks like:

```json
{
  "mcpServers": {
    "tasks-mcp": {
      "url": "https://tasks-mcp.fourandahalfgiraffes.ca/mcp",
      "headers": {
        "Authorization": "Bearer <your-api-key>"
      }
    }
  }
}
```

- **Antigravity CLI (`agy`)**: Merge that block into `~/.gemini/config/mcp_config.json` and open a new `agy` terminal.
- **Claude Desktop / other MCP clients**: Add the same `tasks-mcp` entry to your client's MCP configuration file.
- For local development, use `http://localhost:3001/mcp` while `npm run dev` or `npm run dev:mcp` is running.
- Unauthenticated, invalid, rotated, or soft-deleted **Member** keys are immediately rejected with HTTP `401`.

#### Option 2: Local `stdio` Client (No HTTP Server Needed)

Add the following to `~/.gemini/config/mcp_config.json` (`agy`) or your local MCP client config, replacing `<repo-path>` and `<your-api-key>`:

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

#### Example Prompts to Try

Once connected as any **Member**, try asking your AI assistant:

- *"Give me my morning briefing."* (uses `morning_briefing` and `todo://company/today`)
- *"Who is on the team?"* (reads `todo://company/members`)
- *"What tasks does Dave have?"* (calls `get_tasks_by_member`)
- *"Add a high-priority task for Dave due today: Review release notes."* (calls `add_task`)
- *"Mark that task complete."* (calls `complete_task`)
- *"Set that task back to pending and add a note to its description: Waiting on QA sign-off."* (calls `update_task`)
- *"Share that task with Eve."* (calls `share_task`)
- *"Try assigning a task to Alice."* (as a **User** or **Manager**, demonstrates Role-enforced permission errors)

## Docker & Self-Hosting

The repository ships with a single [Dockerfile](Dockerfile) and [docker-compose.yml](docker-compose.yml) that work for both public demo deployments and private personal instances.

### 1. Configure `.env`

Copy `.env.example` to `.env`:

```sh
cp .env.example .env
```

- **Demo instance** (e.g., `https://tasks-mcp.fourandahalfgiraffes.ca/`):
  ```env
  MCP_PUBLIC_URL=https://tasks-mcp.fourandahalfgiraffes.ca/mcp
  AUTO_SEED=true
  TASKS_TIMEZONE=America/Toronto
  ```
- **Personal instance**:
  ```env
  MCP_PUBLIC_URL=https://your-personal-domain.example/mcp
  AUTO_SEED=false
  TASKS_TIMEZONE=America/Toronto
  ```

### 2. Start with Docker Compose (Separate `web` + `mcp` Services)

```sh
docker compose up -d --build
```

This builds the image once and runs two services sharing the persistent `tasks-data` volume (`/data/tasks.db`):
- `web` on port `3000`
- `mcp` on port `3001` (endpoint `/mcp`)

For a personal instance (`AUTO_SEED=false`), initialize the database once, sign in as `alice`, and immediately change passwords, rotate API keys, and manage **Members** from `/settings` and `/team`:

```sh
docker compose exec web npm run seed
```

To reset a demo instance back to fresh relative due dates:

```sh
docker compose exec web npm run seed:reset
```

### 3. Single-Container Option

If you prefer running both Next.js (`3000`) and the MCP Streamable HTTP server (`3001`) in a single container (e.g., on a PaaS):

```sh
docker build -t tasks-mcp .
docker run -d --name tasks-mcp \
  -p 3000:3000 -p 3001:3001 \
  -v tasks-data:/data \
  -e AUTO_SEED=true \
  -e MCP_PUBLIC_URL=https://tasks-mcp.fourandahalfgiraffes.ca/mcp \
  -e TASKS_TIMEZONE=America/Toronto \
  tasks-mcp
```

### 4. Reverse Proxy Routing (Single HTTPS Domain)

Route `/mcp` to port `3001` and everything else to port `3000` so both the web app and remote MCP server share one HTTPS URL.

**Caddy example:**

```caddyfile
tasks-mcp.fourandahalfgiraffes.ca {
  handle /mcp* {
    reverse_proxy 127.0.0.1:3001
  }
  handle {
    reverse_proxy 127.0.0.1:3000
  }
}
```

**Nginx example:**

```nginx
location /mcp {
    proxy_pass http://127.0.0.1:3001;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_buffering off;
}

location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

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
  - `add_task` (`title`, `assignee_name`, `description?`, `due_date?`, `priority?`)
  - `complete_task` (`task_id`)
  - `update_task` (`task_id`, `status?`, `description?`, `append_description?`)
  - `share_task` (`task_id`, `member_name`)
  - `reassign_task` (`task_id`, `new_assignee_name`)
  - `get_tasks_by_member` (`member_name`, `status_filter?`)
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
- [Implementation Tickets](docs/issues/shared-todo-mcp/issues/) — 7 vertical-slice tickets (all resolved)
- [ADRs](docs/adr/) — architectural decision records
