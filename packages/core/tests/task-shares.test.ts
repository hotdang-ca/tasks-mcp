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

describe("Core Service Seam: Explicit Task Sharing", () => {
  const fixedClock = () => new Date("2026-12-14T15:00:00.000Z");

  it("allows an editor to grant and list active Task Shares idempotently", () => {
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
      const eve = asMember(
        ctx,
        seeded.members.find((m) => m.username === "eve")!.apiKey,
      ); // user

      const aliceTask = ctx.tasks
        .listTasks(alice)
        .tasks.find((t) => t.assignee.id === alice.id)!;

      // Initially no shares on Alice's task
      expect(ctx.tasks.listTaskShares(alice, aliceTask.id)).toEqual([]);

      // Owner shares her task with Manager (Bob) and User (Eve)
      const firstGrant = ctx.tasks.shareTask(alice, aliceTask.id, {
        sharedWithId: bob.id,
      });
      expect(firstGrant.created).toBe(true);
      expect(firstGrant.share.taskId).toBe(aliceTask.id);
      expect(firstGrant.share.sharedWith.id).toBe(bob.id);
      expect(firstGrant.share.sharedBy.id).toBe(alice.id);

      // Re-sharing with Bob is idempotent and returns the same active share
      const duplicateGrant = ctx.tasks.shareTask(alice, aliceTask.id, {
        sharedWithId: bob.id,
      });
      expect(duplicateGrant.created).toBe(false);
      expect(duplicateGrant.share.id).toBe(firstGrant.share.id);

      const secondGrant = ctx.tasks.shareTask(alice, aliceTask.id, {
        sharedWithId: eve.id,
      });
      expect(secondGrant.created).toBe(true);

      const shares = ctx.tasks.listTaskShares(alice, aliceTask.id);
      expect(shares).toHaveLength(2);
      expect(shares.map((s) => s.sharedWith.id)).toEqual([bob.id, eve.id]);
    } finally {
      ctx.close();
    }
  });

  it("overrides Role visibility with full view and edit access and immediately removes access on revoke", () => {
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
      const carol = asMember(
        ctx,
        seeded.members.find((m) => m.username === "carol")!.apiKey,
      ); // manager
      const eve = asMember(
        ctx,
        seeded.members.find((m) => m.username === "eve")!.apiKey,
      ); // user

      const aliceTask = ctx.tasks
        .listTasks(alice)
        .tasks.find((t) => t.assignee.id === alice.id)!;
      const carolTask = ctx.tasks
        .listTasks(carol)
        .tasks.find((t) => t.assignee.id === carol.id)!;

      // Before sharing: Bob (Manager) and Eve (User) cannot see Alice's (Owner) task
      expect(() => ctx.tasks.getTask(bob, aliceTask.id)).toThrow(/permission/i);
      expect(() => ctx.tasks.getTask(eve, aliceTask.id)).toThrow(/permission/i);
      // Before sharing: Eve cannot see Carol's (Manager) task
      expect(() => ctx.tasks.getTask(eve, carolTask.id)).toThrow(/permission/i);

      // Share Alice's task with Bob (Manager) and Eve (User), and Carol's task with Eve (User)
      const bobShare = ctx.tasks.shareTask(alice, aliceTask.id, {
        sharedWithId: bob.id,
      }).share;
      const eveAliceShare = ctx.tasks.shareTask(alice, aliceTask.id, {
        sharedWithId: eve.id,
      }).share;
      const eveCarolShare = ctx.tasks.shareTask(carol, carolTask.id, {
        sharedWithId: eve.id,
      }).share;

      // Manager (Bob) can now view and edit Owner's (Alice's) shared Task
      const bobViewed = ctx.tasks.getTask(bob, aliceTask.id);
      expect(bobViewed.isSharedWithMe).toBe(true);
      expect(bobViewed.permissions.canEdit).toBe(true);
      const bobEdited = ctx.tasks.updateTask(bob, aliceTask.id, {
        status: "in_progress",
      });
      expect(bobEdited.status).toBe("in_progress");

      // User (Eve) can now view and edit Owner's (Alice's) shared Task
      const eveViewedAlice = ctx.tasks.getTask(eve, aliceTask.id);
      expect(eveViewedAlice.isSharedWithMe).toBe(true);
      expect(eveViewedAlice.permissions.canEdit).toBe(true);
      const eveEditedAlice = ctx.tasks.updateTask(eve, aliceTask.id, {
        description: "Reviewed by Eve",
      });
      expect(eveEditedAlice.description).toBe("Reviewed by Eve");

      // User (Eve) can now view and edit Manager's (Carol's) shared Task
      const eveEditedCarol = ctx.tasks.updateTask(eve, carolTask.id, {
        status: "completed",
      });
      expect(eveEditedCarol.status).toBe("completed");

      // Revoking shares immediately removes access
      ctx.tasks.revokeTaskShare(alice, aliceTask.id, bobShare.id);
      ctx.tasks.revokeTaskShare(alice, aliceTask.id, eveAliceShare.id);
      ctx.tasks.revokeTaskShare(carol, carolTask.id, eveCarolShare.id);

      expect(() => ctx.tasks.getTask(bob, aliceTask.id)).toThrow(/permission/i);
      expect(() =>
        ctx.tasks.updateTask(bob, aliceTask.id, { status: "completed" }),
      ).toThrow(/permission/i);
      expect(() => ctx.tasks.getTask(eve, aliceTask.id)).toThrow(/permission/i);
      expect(() => ctx.tasks.getTask(eve, carolTask.id)).toThrow(/permission/i);
      expect(ctx.tasks.listTaskShares(alice, aliceTask.id)).toEqual([]);

      // Re-sharing after revoke creates a fresh active share
      const reShared = ctx.tasks.shareTask(alice, aliceTask.id, {
        sharedWithId: bob.id,
      });
      expect(reShared.created).toBe(true);
      expect(reShared.share.id).not.toBe(bobShare.id);
      expect(ctx.tasks.getTask(bob, aliceTask.id).isSharedWithMe).toBe(true);
    } finally {
      ctx.close();
    }
  });

  it("blocks view-only and unauthorized Members from creating or revoking Task Shares", () => {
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
      const carol = asMember(
        ctx,
        seeded.members.find((m) => m.username === "carol")!.apiKey,
      ); // manager
      const dave = asMember(
        ctx,
        seeded.members.find((m) => m.username === "dave")!.apiKey,
      ); // user
      const eve = asMember(
        ctx,
        seeded.members.find((m) => m.username === "eve")!.apiKey,
      ); // user

      const carolTask = ctx.tasks
        .listTasks(carol)
        .tasks.find((t) => t.assignee.id === carol.id)!;
      const existingCarolShare = ctx.tasks.shareTask(carol, carolTask.id, {
        sharedWithId: dave.id,
      }).share;

      // View-only Manager (Bob viewing Carol's Task) can list shares, but cannot create or revoke
      expect(ctx.tasks.listTaskShares(bob, carolTask.id)).toHaveLength(1);
      expect(() =>
        ctx.tasks.shareTask(bob, carolTask.id, { sharedWithId: eve.id }),
      ).toThrow(/permission/i);
      expect(() =>
        ctx.tasks.revokeTaskShare(bob, carolTask.id, existingCarolShare.id),
      ).toThrow(/permission/i);

      // User (Eve) with no access cannot list, create, or revoke shares on Carol's Task
      expect(() => ctx.tasks.listTaskShares(eve, carolTask.id)).toThrow(
        /permission/i,
      );
      expect(() =>
        ctx.tasks.shareTask(eve, carolTask.id, { sharedWithId: bob.id }),
      ).toThrow(/permission/i);
      expect(() =>
        ctx.tasks.revokeTaskShare(eve, carolTask.id, existingCarolShare.id),
      ).toThrow(/permission/i);

      // Manager (Bob) with no access to Owner's (Alice's) unshared Task cannot list, create, or revoke
      const aliceTask = ctx.tasks
        .listTasks(alice)
        .tasks.find((t) => t.assignee.id === alice.id)!;
      expect(() => ctx.tasks.listTaskShares(bob, aliceTask.id)).toThrow(
        /permission/i,
      );
      expect(() =>
        ctx.tasks.shareTask(bob, aliceTask.id, { sharedWithId: dave.id }),
      ).toThrow(/permission/i);
      expect(() =>
        ctx.tasks.revokeTaskShare(bob, aliceTask.id, "non-existent-share"),
      ).toThrow(/permission/i);

      // Active share recipient (Dave) has full edit access, so he can share & revoke
      const daveAddedShare = ctx.tasks.shareTask(dave, carolTask.id, {
        sharedWithId: eve.id,
      }).share;
      expect(ctx.tasks.listTaskShares(carol, carolTask.id)).toHaveLength(2);
      ctx.tasks.revokeTaskShare(dave, carolTask.id, daveAddedShare.id);
      expect(ctx.tasks.listTaskShares(carol, carolTask.id)).toHaveLength(1);
    } finally {
      ctx.close();
    }
  });

  it("rejects cross-Company, soft-deleted, and self Task Shares, and enforces Company isolation", () => {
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
      const eve = asMember(
        ctx,
        seeded.members.find((m) => m.username === "eve")!.apiKey,
      );

      // Create a second Company and its Owner
      const otherCompany = ctx.repositories.companies.create({
        id: "company-other",
        name: "Other Corp",
        createdAt: fixedClock().toISOString(),
        createdBy: null,
      });
      const otherOwnerRecord = ctx.repositories.members.create({
        id: "member-other-owner",
        companyId: otherCompany.id,
        name: "Zara",
        username: "zara",
        passwordHash: "unused",
        role: "owner",
        apiKey: "key-zara-other",
        createdAt: fixedClock().toISOString(),
        createdBy: null,
      });
      const zara = asMember(ctx, otherOwnerRecord.apiKey);

      const aliceTask = ctx.tasks
        .listTasks(alice)
        .tasks.find((t) => t.assignee.id === alice.id)!;

      // Cross-Company recipient is rejected
      expect(() =>
        ctx.tasks.shareTask(alice, aliceTask.id, { sharedWithId: zara.id }),
      ).toThrow(/active Member in your Company/i);

      // Self-share is rejected
      expect(() =>
        ctx.tasks.shareTask(alice, aliceTask.id, { sharedWithId: alice.id }),
      ).toThrow(/yourself/i);

      // Soft-deleted Member in same Company is rejected
      ctx.repositories.members.softDelete(eve.id, fixedClock().toISOString());
      expect(() =>
        ctx.tasks.shareTask(alice, aliceTask.id, { sharedWithId: eve.id }),
      ).toThrow(/active Member in your Company/i);

      // Cross-Company actor cannot list, share, or revoke on Alice's Task
      expect(() => ctx.tasks.listTaskShares(zara, aliceTask.id)).toThrow(
        /not found/i,
      );
      expect(() =>
        ctx.tasks.shareTask(zara, aliceTask.id, { sharedWithId: zara.id }),
      ).toThrow(/not found/i);
      expect(() =>
        ctx.tasks.revokeTaskShare(zara, aliceTask.id, "share-id"),
      ).toThrow(/not found/i);
    } finally {
      ctx.close();
    }
  });
});
