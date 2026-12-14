import http, { type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { CoreContext } from "@tasks-mcp/core";
import { createTasksMcpServer } from "./server.js";

export const DEFAULT_MCP_HTTP_PORT = 3001;
export const DEFAULT_MCP_HTTP_PATH = "/mcp";

export interface McpHttpServerOptions {
  port?: number;
  host?: string;
}

export interface RunningMcpHttpServer {
  server: http.Server;
  host: string;
  port: number;
  path: string;
  url: string;
  close: () => Promise<void>;
}

function extractBearerToken(
  header: string | string[] | undefined,
): string | null {
  if (typeof header !== "string") return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match ? match[1]! : null;
}

function writeJson(
  res: ServerResponse,
  statusCode: number,
  body: unknown,
  extraHeaders?: Record<string, string>,
): void {
  res.writeHead(statusCode, {
    "content-type": "application/json",
    ...extraHeaders,
  });
  res.end(JSON.stringify(body));
}

export function createMcpHttpServer(ctx: CoreContext): http.Server {
  return http.createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const pathname = new URL(req.url ?? "/", "http://localhost").pathname;
    if (pathname !== DEFAULT_MCP_HTTP_PATH) {
      writeJson(res, 404, { error: "Not found" });
      return;
    }

    const apiKey = extractBearerToken(req.headers.authorization);
    if (!apiKey || !ctx.auth.authenticateApiKey(apiKey)) {
      writeJson(
        res,
        401,
        { error: "Unauthorized: valid Bearer API key required." },
        { "www-authenticate": "Bearer" },
      );
      return;
    }

    const mcpServer = createTasksMcpServer(ctx, apiKey);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    let cleanedUp = false;
    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      void transport.close().catch(() => {});
      void mcpServer.close().catch(() => {});
    };
    res.on("close", cleanup);

    try {
      await mcpServer.connect(transport);
      await transport.handleRequest(req, res);
    } catch (error) {
      cleanup();
      if (!res.headersSent) {
        writeJson(res, 500, {
          jsonrpc: "2.0",
          error: {
            code: -32603,
            message:
              error instanceof Error ? error.message : "Internal server error",
          },
          id: null,
        });
      }
    }
  });
}

export async function startMcpHttpServer(
  ctx: CoreContext,
  options: McpHttpServerOptions = {},
): Promise<RunningMcpHttpServer> {
  const host = options.host;
  const requestedPort = options.port ?? DEFAULT_MCP_HTTP_PORT;
  const server = createMcpHttpServer(ctx);

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    const onListen = () => {
      server.off("error", reject);
      resolve();
    };
    if (host) {
      server.listen(requestedPort, host, onListen);
    } else {
      server.listen(requestedPort, onListen);
    }
  });

  const address = server.address() as AddressInfo;
  const port = address.port;
  const displayHost = host ?? "localhost";
  const url = `http://${displayHost}:${port}${DEFAULT_MCP_HTTP_PATH}`;

  const close = () =>
    new Promise<void>((resolve, reject) => {
      server.close((err) => {
        if (err) reject(err);
        else resolve();
      });
    });

  return {
    server,
    host: displayHost,
    port,
    path: DEFAULT_MCP_HTTP_PATH,
    url,
    close,
  };
}
