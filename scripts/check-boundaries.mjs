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

// Enforce API route authentication: every route.ts under apps/web/src/app/api/
// except auth/login/route.ts must call authenticateRequest in each exported HTTP handler.
const API_DIR = path.join(ROOT, "apps", "web", "src", "app", "api");
const PUBLIC_API_ROUTES = new Set([
  path.join("apps", "web", "src", "app", "api", "auth", "login", "route.ts"),
]);
const HTTP_HANDLER_REGEX =
  /export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE)\s*\(/g;

const authViolations = [];
for (const file of walk(API_DIR)) {
  if (path.basename(file) !== "route.ts") continue;
  const relFile = path.relative(ROOT, file);
  if (PUBLIC_API_ROUTES.has(relFile)) continue;

  const content = fs.readFileSync(file, "utf8");
  const handlers = [...content.matchAll(HTTP_HANDLER_REGEX)];
  if (handlers.length === 0) continue;

  for (let i = 0; i < handlers.length; i++) {
    const match = handlers[i];
    const start = match.index;
    const end = i + 1 < handlers.length ? handlers[i + 1].index : content.length;
    const slice = content.slice(start, end);
    if (!/authenticateRequest\s*\(/.test(slice)) {
      authViolations.push(
        `${relFile}: exported ${match[1]} handler must call authenticateRequest(request, ctx)`,
      );
    }
  }
}

if (authViolations.length > 0) {
  console.error("API auth check failed:");
  for (const v of authViolations) {
    console.error(`  - ${v}`);
  }
  process.exit(1);
}

// Enforce Server Component page authentication: every page.tsx under apps/web/src/app/
// except login/page.tsx must call getSessionMember().
const APP_DIR = path.join(ROOT, "apps", "web", "src", "app");
const PUBLIC_PAGES = new Set([
  path.join("apps", "web", "src", "app", "login", "page.tsx"),
]);

const pageAuthViolations = [];
for (const file of walk(APP_DIR)) {
  if (path.basename(file) !== "page.tsx") continue;
  const relFile = path.relative(ROOT, file);
  if (PUBLIC_PAGES.has(relFile)) continue;

  const content = fs.readFileSync(file, "utf8");
  if (!/getSessionMember\s*\(/.test(content)) {
    pageAuthViolations.push(
      `${relFile}: Server Component page must call getSessionMember()`,
    );
  }
}

if (pageAuthViolations.length > 0) {
  console.error("Page auth check failed:");
  for (const v of pageAuthViolations) {
    console.error(`  - ${v}`);
  }
  process.exit(1);
}

console.log("Boundary and auth checks passed (ADR-0001).");
