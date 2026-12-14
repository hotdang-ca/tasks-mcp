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
