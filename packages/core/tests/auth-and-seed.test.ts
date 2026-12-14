import { describe, expect, it } from "vitest";
import {
  createCoreContext,
  seedDatabase,
  DEFAULT_SEED_PASSWORD,
} from "@tasks-mcp/core";

describe("Core Service Seam: Seeding & Member Authentication", () => {
  const fixedClock = () => new Date("2026-12-14T15:00:00.000Z");

  it("seeds 1 Company, 5 Members (1 Owner, 2 Managers, 2 Users), 8 relative-date Tasks, and at least 1 Task Share idempotently", () => {
    const ctx = createCoreContext(":memory:", {
      clock: fixedClock,
      timeZone: "UTC",
    });

    try {
      const first = seedDatabase(ctx);
      expect(first.alreadySeeded).toBe(false);
      expect(first.company.name).toBe("Acme Corp");
      expect(first.members).toHaveLength(5);

      const roles = first.members.map((m) => m.role).sort();
      expect(roles).toEqual(["manager", "manager", "owner", "user", "user"]);

      expect(first.tasks).toHaveLength(8);
      const todayTasks = first.tasks.filter((t) => t.dueDate === "2026-12-14");
      const overdueTasks = first.tasks.filter(
        (t) => t.dueDate !== null && t.dueDate < "2026-12-14" && t.status !== "completed",
      );
      const completedTasks = first.tasks.filter((t) => t.status === "completed");
      expect(todayTasks.length).toBeGreaterThanOrEqual(2);
      expect(overdueTasks.length).toBeGreaterThanOrEqual(2);
      expect(completedTasks.length).toBeGreaterThanOrEqual(1);
      expect(first.shares.length).toBeGreaterThanOrEqual(1);

      // Idempotent second run does not duplicate records
      const second = seedDatabase(ctx);
      expect(second.alreadySeeded).toBe(true);
      expect(ctx.repositories.members.listByCompany(first.company.id)).toHaveLength(5);
      expect(ctx.repositories.tasks.listByCompany(first.company.id)).toHaveLength(8);

      // Reset soft-deletes previous data and creates a fresh seed
      const reset = seedDatabase(ctx, { reset: true });
      expect(reset.alreadySeeded).toBe(false);
      expect(reset.company.id).not.toBe(first.company.id);
      expect(ctx.repositories.members.listByCompany(reset.company.id)).toHaveLength(5);
      expect(ctx.repositories.tasks.listByCompany(reset.company.id)).toHaveLength(8);
    } finally {
      ctx.close();
    }
  });

  it("authenticates a seeded Member by username/password, resolves session token, and invalidates on logout", () => {
    const ctx = createCoreContext(":memory:", {
      clock: fixedClock,
      timeZone: "UTC",
    });

    try {
      const seeded = seedDatabase(ctx);
      const owner = seeded.members.find((m) => m.role === "owner")!;

      const login = ctx.auth.loginWithPassword({
        username: owner.username,
        password: DEFAULT_SEED_PASSWORD,
      });
      expect(login).not.toBeNull();
      expect(login!.member.id).toBe(owner.id);
      expect(login!.member.role).toBe("owner");
      expect(login!.member.companyName).toBe("Acme Corp");
      expect("passwordHash" in login!.member).toBe(false);
      expect("apiKey" in login!.member).toBe(false);

      // Valid session resolves member
      const resolved = ctx.auth.authenticateSessionToken(login!.sessionToken);
      expect(resolved?.id).toBe(owner.id);

      // Wrong password fails
      expect(
        ctx.auth.loginWithPassword({
          username: owner.username,
          password: "wrong-password",
        }),
      ).toBeNull();

      // Unknown username fails
      expect(
        ctx.auth.loginWithPassword({
          username: "nobody",
          password: DEFAULT_SEED_PASSWORD,
        }),
      ).toBeNull();

      // Logout soft-deletes the session so token is rejected
      ctx.auth.logoutSession(login!.sessionToken);
      expect(ctx.auth.authenticateSessionToken(login!.sessionToken)).toBeNull();
    } finally {
      ctx.close();
    }
  });

  it("authenticates via API key and immediately rejects soft-deleted Members on login, session, and API key", () => {
    const ctx = createCoreContext(":memory:", {
      clock: fixedClock,
      timeZone: "UTC",
    });

    try {
      const seeded = seedDatabase(ctx);
      const user = seeded.members.find((m) => m.role === "user")!;

      // Valid API key works
      const byKey = ctx.auth.authenticateApiKey(user.apiKey);
      expect(byKey?.id).toBe(user.id);
      expect(byKey?.role).toBe("user");

      // Invalid API key fails
      expect(ctx.auth.authenticateApiKey("tmcp_invalid")).toBeNull();

      // Create an active session before soft-deleting
      const login = ctx.auth.loginWithPassword({
        username: user.username,
        password: DEFAULT_SEED_PASSWORD,
      });
      expect(login).not.toBeNull();

      // Soft-delete the Member
      ctx.repositories.members.softDelete(user.id, fixedClock().toISOString());

      // All auth paths immediately reject the soft-deleted Member
      expect(ctx.auth.authenticateApiKey(user.apiKey)).toBeNull();
      expect(ctx.auth.authenticateSessionToken(login!.sessionToken)).toBeNull();
      expect(
        ctx.auth.loginWithPassword({
          username: user.username,
          password: DEFAULT_SEED_PASSWORD,
        }),
      ).toBeNull();
    } finally {
      ctx.close();
    }
  });
});
