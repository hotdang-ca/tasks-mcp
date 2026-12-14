# 07: MCP Task Sharing, Status Updates & Description Appending

**What to build:** Expand the MCP server tool surface so AI assistants can share **Tasks** with other active **Company** **Members**, change a **Task's** status to any valid state (including `pending`, `in_progress`, or `completed`), and set or append to a **Task's** description — enforcing the exact same **Role** and **Task Share** permissions as the web app.

**Blocked by:** 05: MCP Server (`stdio`) — Resources, Tools & Morning Briefing Prompt

**Status:** resolved

- [x] Tool `share_task(task_id, member_name)` resolves `member_name` case-insensitively (listing valid active **Company** **Member** names on mismatch), enforces edit permission on the **Task**, creates a **Task Share** (or reports if already shared), and rejects self-sharing or unauthorized callers with LLM-friendly `isError: true` messages
- [x] Tool `update_task(task_id, status?, description?, append_description?)` allows authorized editors to change a **Task's** status (including resetting back to `pending` or `in_progress`), replace its description, or append text to its existing description while preserving prior notes
- [x] Tool `add_task` accepts an optional `description` field when creating a **Task**
- [x] All new/updated MCP tool schemas use `.strict()` Zod object validation and re-validate the caller's API key on every request
- [x] Vitest MCP Protocol Seam suite verifies `share_task` (grant, idempotency, unknown **Member**, unauthorized caller, recipient visibility), `update_task` (status to `pending`, description set/append, validation errors, permission denial), and `add_task` with description
- [x] Update `spec.md` and `README.md` to document the new MCP tools
