# 05: MCP Server (`stdio`) — Resources, Tools & Morning Briefing Prompt

**What to build:** Build the standalone MCP server using `@modelcontextprotocol/sdk` with the `stdio` transport authenticated via `TASKS_API_KEY`, exposing both Resources (`todo://company/today`, `todo://company/members`), all 4 Tools (`add_task`, `complete_task`, `reassign_task`, `get_tasks_by_member`) with strict Zod validation and LLM-friendly error messages, and the `morning_briefing` Prompt, enforcing the exact same **Role** and **Task Share** permissions as the web app.

**Blocked by:** 02: Task Dashboard, Role-Based Visibility & Task CRUD, 03: Explicit Task Sharing

**Status:** ready-for-agent

- [ ] `stdio` entrypoint authenticates the caller via `TASKS_API_KEY` and fails fast with a clear error when missing, invalid, or belonging to a soft-deleted **Member**
- [ ] Resource `todo://company/today` returns JSON with `date`, `timezone`, and visible **Tasks** grouped by assignee **Member** — `today` includes completed **Tasks** due today, `overdue` includes only non-completed **Tasks** due before today, future/undated **Tasks** are excluded, and **Members** with no visible **Tasks** in either bucket are omitted
- [ ] Resource `todo://company/members` returns all active **Company** **Members** and their **Roles** (never credentials or API keys) for any authenticated **Role**
- [ ] Tools `add_task`, `complete_task`, `reassign_task`, and `get_tasks_by_member` validate inputs strictly with Zod, resolve **Member** names case-insensitively, enforce **Role** and **Task Share** rules, and return LLM-friendly `isError: true` messages (listing valid active **Member** names on unknown assignee/**Member**, explaining permission denials clearly, and adding a helpful note when visibility hides **Tasks**)
- [ ] Prompt `morning_briefing` fetches the caller's `todo://company/today` snapshot and instructs the LLM to produce a concise, encouraging daily summary grouped by person highlighting overdue and high-priority **Tasks**
- [ ] Vitest MCP Protocol Seam suite using `@modelcontextprotocol/sdk` in-memory transport verifies every Resource, Tool, Prompt, Zod validation failure, unknown-name suggestion, and **Task Share** / **Role** boundary across **Owner**, **Manager**, and **User** callers
