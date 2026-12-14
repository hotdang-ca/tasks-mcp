import { spawn, spawnSync } from "node:child_process";

const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
const mode = (process.env.TASKS_MODE ?? "all").trim().toLowerCase();
const autoSeed = ["1", "true", "yes"].includes(
  (process.env.AUTO_SEED ?? "").trim().toLowerCase(),
);

if (!["all", "web", "mcp"].includes(mode)) {
  console.error(
    `[start] Invalid TASKS_MODE "${mode}". Expected "all", "web", or "mcp".`,
  );
  process.exit(1);
}

if (autoSeed) {
  console.log("[start] AUTO_SEED enabled — running idempotent database seed...");
  const seed = spawnSync(npmCmd, ["run", "seed"], {
    stdio: "inherit",
    env: process.env,
  });
  if (seed.status !== 0) {
    console.error(`[start] Seed failed with exit code ${seed.status ?? 1}`);
    process.exit(seed.status ?? 1);
  }
}

const services = [];
if (mode === "all" || mode === "web") {
  services.push({
    name: "web",
    args: ["run", "start", "--workspace=@tasks-mcp/web"],
    env: {
      ...process.env,
      HOSTNAME: process.env.HOSTNAME || "0.0.0.0",
      PORT: process.env.PORT || "3000",
    },
  });
}
if (mode === "all" || mode === "mcp") {
  services.push({
    name: "mcp",
    args: ["run", "start:http", "--workspace=@tasks-mcp/mcp"],
    env: {
      ...process.env,
      MCP_PORT: process.env.MCP_PORT || "3001",
    },
  });
}

const children = services.map((service) =>
  spawn(npmCmd, service.args, {
    stdio: "inherit",
    env: service.env,
  }),
);

let shuttingDown = false;

function shutdown(signal, exitCode) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed && child.exitCode === null) {
      child.kill(signal);
    }
  }
  if (typeof exitCode === "number") {
    process.exitCode = exitCode;
  }
}

process.on("SIGINT", () => shutdown("SIGINT", 0));
process.on("SIGTERM", () => shutdown("SIGTERM", 0));

children.forEach((child, idx) => {
  child.on("exit", (code, signal) => {
    if (shuttingDown) return;
    const serviceName = services[idx].name;
    if (code !== 0 && signal === null) {
      console.error(`[start] ${serviceName} exited with code ${code}`);
      shutdown("SIGTERM", code ?? 1);
    }
  });
});
