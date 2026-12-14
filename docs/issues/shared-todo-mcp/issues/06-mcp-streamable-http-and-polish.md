# 06: MCP Streamable HTTP Transport & Dev/Deploy Polish

**What to build:** Add the standalone Streamable HTTP entrypoint to the MCP server (default port `3001`, endpoint `/mcp`) with per-request/session `Authorization: Bearer <api_key>` authentication, wire up ergonomic root workspace scripts (`dev`, `test`, `build`, `seed`), and write a concise README documenting local setup, seeded credentials, and how to connect both `stdio` and Streamable HTTP MCP clients.

**Blocked by:** 05: MCP Server (`stdio`) — Resources, Tools & Morning Briefing Prompt

**Status:** ready-for-agent

- [ ] Standalone Streamable HTTP MCP server runs on configurable port (default `3001`) serving `/mcp` using `@modelcontextprotocol/sdk`'s `StreamableHTTPServerTransport`
- [ ] Every Streamable HTTP request/session validates `Authorization: Bearer <api_key>`, rejecting missing, invalid, or soft-deleted **Members'** keys with HTTP `401` and binding the MCP server context strictly to the authenticated **Member**
- [ ] Streamable HTTP smoke test verifies an authenticated MCP client can list/read resources and call tools over HTTP while unauthenticated or revoked-key requests receive `401`
- [ ] Root workspace scripts cleanly run database seeding (`seed` / `seed:reset`), full test suite (`test`), strict TypeScript typecheck & Next.js production build (`build`), and local dev servers (`dev`)
- [ ] README covers prerequisites, local quickstart, seeded **Member** credentials, web app URLs, and copy-paste MCP client setup for both `stdio` and Streamable HTTP

## Comments

- Retro note (from Ticket 05): When documenting `@modelcontextprotocol/inspector` for `stdio` in `README.md`, pass `-e TASKS_API_KEY="<key>"` explicitly (Inspector does not forward arbitrary parent shell env vars).
