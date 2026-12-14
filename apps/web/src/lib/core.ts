import {
  createCoreContext,
  resolveDefaultDbPath,
  type CoreContext,
} from "@tasks-mcp/core";

let testOverride: CoreContext | null = null;

declare global {
  var __tasksMcpCoreContext: CoreContext | undefined;
}

export function setCoreContextForTests(ctx: CoreContext | null): void {
  testOverride = ctx;
}

export function getCoreContext(): CoreContext {
  if (testOverride) {
    return testOverride;
  }
  if (!globalThis.__tasksMcpCoreContext) {
    globalThis.__tasksMcpCoreContext = createCoreContext(resolveDefaultDbPath());
  }
  return globalThis.__tasksMcpCoreContext;
}
