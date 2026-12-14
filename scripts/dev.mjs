import { spawn } from "node:child_process";

const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";

const services = [
  { name: "web", args: ["run", "dev", "--workspace=@tasks-mcp/web"] },
  { name: "mcp", args: ["run", "dev", "--workspace=@tasks-mcp/mcp"] },
];

const children = services.map((service) =>
  spawn(npmCmd, service.args, {
    stdio: "inherit",
    env: process.env,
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
      console.error(`[dev] ${serviceName} exited with code ${code}`);
      shutdown("SIGTERM", code ?? 1);
    }
  });
});
