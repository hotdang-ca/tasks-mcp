export const MCP_SERVER_NAME = "tasks-mcp";
export const MCP_SERVER_VERSION = "0.1.0";

export {
  authenticateMcpApiKey,
  buildTodaySnapshot,
  createTasksMcpServer,
  requireMcpApiKey,
  resolveTimeZone,
  type TodayMemberBucket,
  type TodaySnapshot,
  type TodayTask,
} from "./server.js";

export {
  createMcpHttpServer,
  DEFAULT_MCP_HTTP_PATH,
  DEFAULT_MCP_HTTP_PORT,
  startMcpHttpServer,
  type McpHttpServerOptions,
  type RunningMcpHttpServer,
} from "./http-server.js";
