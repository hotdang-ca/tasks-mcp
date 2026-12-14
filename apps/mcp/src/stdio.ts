import path from "node:path";
import { fileURLToPath } from "node:url";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createCoreContext, resolveDefaultDbPath } from "@tasks-mcp/core";
import { createTasksMcpServer, requireMcpApiKey } from "./server.js";

const MCP_PACKAGE_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

async function main(): Promise<void> {
  let apiKey: string;
  try {
    apiKey = requireMcpApiKey(process.env.TASKS_API_KEY);
  } catch (error) {
    console.error(
      `Error: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
  }

  const dbPath = resolveDefaultDbPath(MCP_PACKAGE_DIR);
  const ctx = createCoreContext(dbPath);

  let server;
  try {
    server = createTasksMcpServer(ctx, apiKey);
  } catch (error) {
    ctx.close();
    console.error(
      `Error: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
  }

  const transport = new StdioServerTransport();

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    try {
      await server.close();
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

  await server.connect(transport);
}

main().catch((error) => {
  console.error(
    `Fatal MCP stdio server error: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exit(1);
});
