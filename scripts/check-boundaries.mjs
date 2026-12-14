import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const TARGET_DIRS = ["apps", "packages/core/src"];
const ALLOWED_DB_PREFIXES = [
  path.join("packages", "core", "src", "db") + path.sep,
  path.join("packages", "core", "src", "repositories") + path.sep,
  path.join("packages", "core", "src", "context.ts"),
];

const BANNED_PATTERNS = [
  {
    regex: /from\s+["']better-sqlite3["']/,
    reason: "better-sqlite3 is restricted to packages/core/src/db (ADR-0001)",
  },
  {
    regex: /from\s+["']drizzle-orm(?:\/[^"']*)?["']/,
    reason: "drizzle-orm is restricted to packages/core/src/{db,repositories} (ADR-0001)",
  },
  {
    regex: /(?:from|export\s+\*\s+from)\s+["']\.\/(?:db\/|repositories\/sqlite)/,
    reason: "SQLite/Drizzle internals must not be re-exported or imported past the repository boundary (ADR-0001)",
  },
];

function walk(dir, results = []) {
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next" || entry.name === "dist") {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, results);
    } else if (/\.(ts|tsx|mts|js|mjs)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

const violations = [];

for (const relDir of TARGET_DIRS) {
  const files = walk(path.join(ROOT, relDir));
  for (const file of files) {
    const relFile = path.relative(ROOT, file);
    const isAllowedDbFile = ALLOWED_DB_PREFIXES.some(
      (prefix) => relFile === prefix || relFile.startsWith(prefix),
    );
    if (isAllowedDbFile) continue;

    // Next.js config references better-sqlite3 in serverExternalPackages (not an import)
    const content = fs.readFileSync(file, "utf8");
    const lines = content.split("\n");
    lines.forEach((line, idx) => {
      for (const { regex, reason } of BANNED_PATTERNS) {
        if (regex.test(line)) {
          violations.push(`${relFile}:${idx + 1}: ${reason}`);
        }
      }
    });
  }
}

if (violations.length > 0) {
  console.error("Boundary check failed:");
  for (const v of violations) {
    console.error(`  - ${v}`);
  }
  process.exit(1);
}

console.log("Boundary check passed (ADR-0001).");
