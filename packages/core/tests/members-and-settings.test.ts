import { describe, expect, it } from "vitest";
import {
  createCoreContext,
  seedDatabase,
  type AuthenticatedMember,
  type CoreContext,
} from "@tasks-mcp/core";

function asMember(ctx: CoreContext, apiKey: string): AuthenticatedMember {
  const member = ctx.auth.authenticateApiKey(apiKey);
  if (!member) {
    throw new Error(`Failed to authenticate seeded member for apiKey ${apiKey}`);
  }
  return member;
}

describe("Core Service Seam: Team Directory, Member Management & Account Settings", () => {
  const fixedClock = () => new Date("2026-12-14T15:00:00.000Z");

  it("allows all active Roles to list their Company Member directory without exposing secrets", () => {
    const ctx = createCoreContext(":memory:", {
      clock: fixedClock,
      timeZone: "UTC",
    });

    try {
      const seeded = seedDatabase(ctx);
      const alice = asMember(
        ctx,
        seeded.members.find((m) => m.username === "alice")!.apiKey,
      ); // owner
      const bob = asMember(
        ctx,
        seeded.members.find((m) => m.username === "bob")!.apiKey,
      ); // manager
      const dave = asMember(
        ctx,
        seeded.members.find((m) => m.username === "dave")!.apiKey,
      ); // user

      for (const actor of [alice, bob, dave]) {
        const members = ctx.members.listMembers(actor);
        expect(members).toHaveLength(5);
        expect(members.map((m) => m.username)).toEqual([
          "alice",
          "bob",
          "carol",
          "dave",
          "eve",
        ]);
        for (const m of members) {
          expect(Object.keys(m).sort()).toEqual([
            "companyId",
            "createdAt",
            "id",
            "name",
            "role",
            "username",
          ]);
          expect("passwordHash" in m).toBe(false);
          expect("apiKey" in m).toBe(false);
        }
      }
    } finally {
      ctx.close();
    }
  });

  it("allows Owners to create Members with globally unique usernames and rejects non-Owners", () => {
    const ctx = createCoreContext(":memory:", {
      clock: fixedClock,
      timeZone: "UTC",
    });

    try {
      const seeded = seedDatabase(ctx);
      const alice = asMember(
        ctx,
        seeded.members.find((m) => m.username === "alice")!.apiKey,
      );
      const bob = asMember(
        ctx,
        seeded.members.find((m) => m.username === "bob")!.apiKey,
      );
      const dave = asMember(
        ctx,
        seeded.members.find((m) => m.username === "dave")!.apiKey,
      );

      // Owner creates a new Member
      const created = ctx.members.createMember(alice, {
        name: "Frank New",
        username: "frank",
        password: "secretpassword",
        role: "user",
      });
      expect(created.name).toBe("Frank New");
      expect(created.username).toBe("frank");
      expect(created.role).toBe("user");
      expect(created.companyId).toBe(alice.companyId);
      expect("passwordHash" in created).toBe(false);
      expect("apiKey" in created).toBe(false);

      // Created member can log in immediately
      const login = ctx.auth.loginWithPassword({
        username: "frank",
        password: "secretpassword",
      });
      expect(login).not.toBeNull();
      expect(login!.member.id).toBe(created.id);

      // Duplicate active username is rejected
      expect(() =>
        ctx.members.createMember(alice, {
          name: "Frank Clone",
          username: "frank",
          password: "secretpassword",
          role: "user",
        }),
      ).toThrowError(/username/i);

      // Managers and Users are forbidden
      for (const nonOwner of [bob, dave]) {
        expect(() =>
          ctx.members.createMember(nonOwner, {
            name: "Grace Denied",
            username: "grace",
            password: "secretpassword",
            role: "user",
          }),
        ).toThrowError(/owner/i);
      }
    } finally {
      ctx.close();
    }
  });

  it("allows Owners to update Member name and Role, while rejecting demotion of the last active Owner", () => {
    const ctx = createCoreContext(":memory:", {
      clock: fixedClock,
      timeZone: "UTC",
    });

    try {
      const seeded = seedDatabase(ctx);
      const alice = asMember(
        ctx,
        seeded.members.find((m) => m.username === "alice")!.apiKey,
      );
      const bob = asMember(
        ctx,
        seeded.members.find((m) => m.username === "bob")!.apiKey,
      );
      const dave = asMember(
        ctx,
        seeded.members.find((m) => m.username === "dave")!.apiKey,
      );

      // Cannot demote Alice when she is the only active Owner
      expect(() =>
        ctx.members.updateMember(alice, alice.id, { role: "manager" }),
      ).toThrowError(/last active owner/i);

      // Owner can rename herself without demoting
      const renamedAlice = ctx.members.updateMember(alice, alice.id, {
        name: "Alice Chief",
      });
      expect(renamedAlice.name).toBe("Alice Chief");
      expect(renamedAlice.role).toBe("owner");

      // Owner promotes Bob to Owner
      const promotedBob = ctx.members.updateMember(alice, bob.id, {
        name: "Bob Co-Owner",
        role: "owner",
      });
      expect(promotedBob.name).toBe("Bob Co-Owner");
      expect(promotedBob.role).toBe("owner");

      // Now Alice CAN be demoted because Bob is also an active Owner
      const demotedAlice = ctx.members.updateMember(alice, alice.id, {
        role: "manager",
      });
      expect(demotedAlice.role).toBe("manager");

      // Non-owner cannot update anyone
      expect(() =>
        ctx.members.updateMember(dave, bob.id, { name: "Hacked" }),
      ).toThrowError(/owner/i);
    } finally {
      ctx.close();
    }
  });

  it("allows Owners to reset Member passwords and rotate Member API keys while rejecting non-Owners", () => {
    const ctx = createCoreContext(":memory:", {
      clock: fixedClock,
      timeZone: "UTC",
    });

    try {
      const seeded = seedDatabase(ctx);
      const alice = asMember(
        ctx,
        seeded.members.find((m) => m.username === "alice")!.apiKey,
      );
      const bob = asMember(
        ctx,
        seeded.members.find((m) => m.username === "bob")!.apiKey,
      );
      const daveRecord = seeded.members.find((m) => m.username === "dave")!;
      const dave = asMember(ctx, daveRecord.apiKey);

      // Owner resets Dave's password
      ctx.members.resetMemberPassword(alice, dave.id, {
        newPassword: "new-strong-password",
      });

      expect(
        ctx.auth.loginWithPassword({
          username: "dave",
          password: "password123",
        }),
      ).toBeNull();
      expect(
        ctx.auth.loginWithPassword({
          username: "dave",
          password: "new-strong-password",
        }),
      ).not.toBeNull();

      // Owner rotates Dave's API key
      const oldApiKey = daveRecord.apiKey;
      const rotated = ctx.members.rotateMemberApiKey(alice, dave.id);
      expect(rotated.member.id).toBe(dave.id);
      expect(rotated.apiKey).not.toBe(oldApiKey);
      expect(rotated.apiKey.startsWith("tmcp_")).toBe(true);

      // Old key is invalidated; new key authenticates Dave
      expect(ctx.auth.authenticateApiKey(oldApiKey)).toBeNull();
      expect(ctx.auth.authenticateApiKey(rotated.apiKey)?.id).toBe(dave.id);

      // Non-owners are rejected
      expect(() =>
        ctx.members.resetMemberPassword(bob, dave.id, {
          newPassword: "another-password",
        }),
      ).toThrowError(/owner/i);
      expect(() =>
        ctx.members.rotateMemberApiKey(bob, dave.id),
      ).toThrowError(/owner/i);
    } finally {
      ctx.close();
    }
  });

  it("allows Owners to soft-delete Members, invalidating sessions & API keys while preserving Tasks, and blocks self-delete / cross-Company actions", () => {
    const ctx = createCoreContext(":memory:", {
      clock: fixedClock,
      timeZone: "UTC",
    });

    try {
      const seeded = seedDatabase(ctx);
      const alice = asMember(
        ctx,
        seeded.members.find((m) => m.username === "alice")!.apiKey,
      );
      const bob = asMember(
        ctx,
        seeded.members.find((m) => m.username === "bob")!.apiKey,
      );
      const daveRecord = seeded.members.find((m) => m.username === "dave")!;
      const dave = asMember(ctx, daveRecord.apiKey);

      // Dave logs in to get an active web session
      const daveLogin = ctx.auth.loginWithPassword({
        username: "dave",
        password: "password123",
      })!;
      expect(ctx.auth.authenticateSessionToken(daveLogin.sessionToken)?.id).toBe(
        dave.id,
      );

      // Count Dave's tasks before soft-delete
      const daveTaskIds = ctx.tasks
        .listTasks(alice)
        .tasks.filter((t) => t.assignee.id === dave.id)
        .map((t) => t.id);
      expect(daveTaskIds.length).toBeGreaterThan(0);

      // Owner cannot soft-delete self
      expect(() => ctx.members.softDeleteMember(alice, alice.id)).toThrowError(
        /yourself|own account/i,
      );

      // Non-owner cannot soft-delete
      expect(() => ctx.members.softDeleteMember(bob, dave.id)).toThrowError(
        /owner/i,
      );

      // Owner soft-deletes Dave
      ctx.members.softDeleteMember(alice, dave.id);

      // Dave disappears from directory
      expect(
        ctx.members.listMembers(alice).some((m) => m.id === dave.id),
      ).toBe(false);

      // Dave's session, API key, and login are immediately rejected
      expect(ctx.auth.authenticateSessionToken(daveLogin.sessionToken)).toBeNull();
      expect(ctx.auth.authenticateApiKey(daveRecord.apiKey)).toBeNull();
      expect(
        ctx.auth.loginWithPassword({ username: "dave", password: "password123" }),
      ).toBeNull();

      // Historical Tasks assigned to Dave are preserved and still readable by Owner
      const remainingTasks = ctx.tasks.listTasks(alice).tasks;
      for (const taskId of daveTaskIds) {
        const task = remainingTasks.find((t) => t.id === taskId);
        expect(task).toBeDefined();
        expect(task!.assignee.name).toBe("Dave User");
      }

      // Cross-company isolation: another Company's Owner cannot manage Acme Members
      const otherCompany = ctx.repositories.companies.create({
        id: "company-other",
        name: "Other Co",
        createdAt: fixedClock().toISOString(),
        createdBy: "test",
      });
      const otherOwnerRecord = ctx.repositories.members.create({
        id: "other-owner",
        companyId: otherCompany.id,
        name: "Zoe Owner",
        username: "zoe",
        passwordHash: daveRecord.passwordHash,
        role: "owner",
        apiKey: "tmcp_other_owner_key",
        createdAt: fixedClock().toISOString(),
        createdBy: "test",
      });
      const otherOwner = asMember(ctx, otherOwnerRecord.apiKey);

      expect(ctx.members.listMembers(otherOwner).map((m) => m.username)).toEqual([
        "zoe",
      ]);
      expect(() =>
        ctx.members.updateMember(otherOwner, bob.id, { name: "Cross-tenant" }),
      ).toThrowError(/not found/i);
      expect(() =>
        ctx.members.softDeleteMember(otherOwner, bob.id),
      ).toThrowError(/not found/i);

      // Global active username uniqueness across Companies
      expect(() =>
        ctx.members.createMember(otherOwner, {
          name: "Bob Collision",
          username: "bob",
          password: "secretpassword",
          role: "user",
        }),
      ).toThrowError(/username/i);

      // Soft-deleted Member's username can be reused
      const recreatedDave = ctx.members.createMember(alice, {
        name: "Dave Rejoined",
        username: "dave",
        password: "newsecretpassword",
        role: "user",
      });
      expect(recreatedDave.username).toBe("dave");
      expect(recreatedDave.id).not.toBe(dave.id);
    } finally {
      ctx.close();
    }
  });

  it("allows any authenticated Member to change their own password and view/rotate their own API key", () => {
    const ctx = createCoreContext(":memory:", {
      clock: fixedClock,
      timeZone: "UTC",
    });

    try {
      const seeded = seedDatabase(ctx);
      const daveRecord = seeded.members.find((m) => m.username === "dave")!;
      const dave = asMember(ctx, daveRecord.apiKey);

      // View own API key
      expect(ctx.auth.getOwnApiKey(dave)).toBe(daveRecord.apiKey);

      // Reject wrong current password
      expect(() =>
        ctx.auth.changeOwnPassword(dave, {
          currentPassword: "wrong-password",
          newPassword: "new-password-456",
        }),
      ).toThrowError(/current password/i);

      // Change own password with correct current password
      ctx.auth.changeOwnPassword(dave, {
        currentPassword: "password123",
        newPassword: "new-password-456",
      });

      expect(
        ctx.auth.loginWithPassword({
          username: "dave",
          password: "password123",
        }),
      ).toBeNull();
      expect(
        ctx.auth.loginWithPassword({
          username: "dave",
          password: "new-password-456",
        }),
      ).not.toBeNull();

      // Rotate own API key
      const rotatedKey = ctx.auth.rotateOwnApiKey(dave);
      expect(rotatedKey).not.toBe(daveRecord.apiKey);
      expect(rotatedKey.startsWith("tmcp_")).toBe(true);
      expect(ctx.auth.getOwnApiKey(dave)).toBe(rotatedKey);
      expect(ctx.auth.authenticateApiKey(daveRecord.apiKey)).toBeNull();
      expect(ctx.auth.authenticateApiKey(rotatedKey)?.id).toBe(dave.id);
    } finally {
      ctx.close();
    }
  });
});
