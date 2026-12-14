import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["packages/*/tests/**/*.test.ts", "apps/*/tests/**/*.test.ts"],
  },
  resolve: {
    alias: {
      "@tasks-mcp/core": path.resolve(__dirname, "packages/core/src/index.ts"),
      "@": path.resolve(__dirname, "apps/web/src"),
    },
  },
});
