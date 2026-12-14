import { createCoreContext, resolveDefaultDbPath } from "./context.js";
import { DEFAULT_SEED_PASSWORD, seedDatabase } from "./seed.js";

const reset = process.argv.includes("--reset");
const dbPath = resolveDefaultDbPath();

const ctx = createCoreContext(dbPath);
try {
  const result = seedDatabase(ctx, { reset });
  if (result.alreadySeeded) {
    console.log(
      `Database at ${dbPath} is already seeded (Company: ${result.company.name}). Pass --reset to re-seed.`,
    );
  } else {
    console.log(
      `Seeded ${dbPath}: 1 Company (${result.company.name}), ${result.members.length} Members, ${result.tasks.length} Tasks, ${result.shares.length} Task Share(s).`,
    );
  }

  console.log("\nSeeded Members (dev password: " + DEFAULT_SEED_PASSWORD + "):");
  for (const member of result.members) {
    console.log(
      `  - ${member.name} (@${member.username}) [${member.role}] | API key: ${member.apiKey}`,
    );
  }
} finally {
  ctx.close();
}
