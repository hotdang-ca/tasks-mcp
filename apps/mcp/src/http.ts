import { createCoreContext, resolveDefaultDbPath } from "@tasks-mcp/core";
import { DEFAULT_MCP_HTTP_PORT, startMcpHttpServer } from "./http-server.js";

function parsePort(raw: string | undefined): number {
  if (!raw || raw.trim().length === 0) {
    return DEFAULT_MCP_HTTP_PORT;
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) {
    throw new Error(
      `Invalid port "${raw}". Set MCP_PORT (or PORT) to an integer between 0 and 65535.`,
    );
  }
  return parsed;
}

async function main(): Promise<void> {
  const port = parsePort(process.env.MCP_PORT ?? process.env.PORT);
  const host = process.env.MCP_HOST?.trim() || undefined;
  const dbPath = resolveDefaultDbPath();
  const ctx = createCoreContext(dbPath);

  let running;
  try {
    running = await startMcpHttpServer(ctx, { port, host });
  } catch (error) {
    ctx.close();
    throw error;
  }

  console.log(`MCP Streamable HTTP server listening on ${running.url}`);

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    try {
      await running.close();
    } finally {
      ctx.close();
    }
  };

  process.on("SIGINT", () => {
    void shutdown().finally(() => process.exit(0));
  });
  process.on("SIGTERM", () => {
    void shutdown().finally(() => process.exit(0));
  });
}

main().catch((error) => {
  console.error(
    `Fatal MCP Streamable HTTP server error: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exit(1);
});
