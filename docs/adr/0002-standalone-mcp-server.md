# Standalone MCP server process alongside Next.js

We run the MCP server (`apps/mcp`) as a standalone Node process supporting both `stdio` and Streamable HTTP (port `3001`, `/mcp`), separate from the Next.js web app (`apps/web`, port `3000`), with both sharing `packages/core` and the SQLite database. Embedding Streamable HTTP/SSE inside Next.js App Router route handlers complicates long-lived streaming connections and session lifecycles, whereas a standalone server cleanly supports both local `stdio` clients and remote HTTP deployments with a single implementation.
