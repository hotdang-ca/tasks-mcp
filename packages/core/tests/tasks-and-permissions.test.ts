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

describe("Core Service Seam: Task Visibility, Permissions & CRUD", () => {
  const fixedClock = () => new Date("2026-12-14T15:00:00.000Z");

  it("enforces Role visibility matrix (Owner, Manager, User) including Task Shares and deterministic today/overdue buckets", () => {
    const ctx = createCoreContext(":memory:", {
      clock: fixedClock,
      timeZone: "UTC",
    });

    try {
      const seeded = seedDatabase(ctx);
      const alice = asMember(ctx, seeded.members.find((m) => m.username === "alice")!.apiKey); // owner
      const bob = asMember(ctx, seeded.members.find((m) => m.username === "bob")!.apiKey); // manager
      const carol = asMember(ctx, seeded.members.find((m) => m.username === "carol")!.apiKey); // manager
      const dave = asMember(ctx, seeded.members.find((m) => m.username === "dave")!.apiKey); // user
      const eve = asMember(ctx, seeded.members.find((m) => m.username === "eve")!.apiKey); // user

      // Owner (Alice) sees all 8 seeded tasks in the Company
      const aliceAll = ctx.tasks.listTasks(alice);
      expect(aliceAll.today).toBe("2026-12-14");
      expect(aliceAll.tasks).toHaveLength(8);
      expect(aliceAll.tasks.every((t) => t.permissions.canEdit && t.permissions.canReassign && t.permissions.canSoftDelete)).toBe(true);

      // Manager (Bob) sees his own, Carol's (other Manager), Dave's and Eve's (Users),
      // but NOT Alice's (Owner) unshared tasks (6 of 8 tasks).
      const bobAll = ctx.tasks.listTasks(bob);
      expect(bobAll.tasks).toHaveLength(6);
      expect(bobAll.tasks.some((t) => t.assignee.id === alice.id)).toBe(false);

      // Bob sees Carol's Manager task as view-only
      const carolTaskForBob = bobAll.tasks.find((t) => t.title === "Publish incident postmortem")!;
      expect(carolTaskForBob).toBeDefined();
      expect(carolTaskForBob.permissions.canEdit).toBe(false);
      expect(carolTaskForBob.permissions.canReassign).toBe(false);
      expect(carolTaskForBob.permissions.canSoftDelete).toBe(false);

      // Bob sees Dave's User task as editable, reassignable, and soft-deletable
      const daveTaskForBob = bobAll.tasks.find((t) => t.title === "Implement CSV export endpoint")!;
      expect(daveTaskForBob).toBeDefined();
      expect(daveTaskForBob.permissions.canEdit).toBe(true);
      expect(daveTaskForBob.permissions.canReassign).toBe(true);
      expect(daveTaskForBob.permissions.canSoftDelete).toBe(true);

      // User (Dave) sees his 2 own tasks + Bob's task explicitly shared with Dave (3 total)
      const daveAll = ctx.tasks.listTasks(dave);
      expect(daveAll.tasks).toHaveLength(3);
      const sharedBobTask = daveAll.tasks.find((t) => t.title === "Run sprint retrospective")!;
      expect(sharedBobTask).toBeDefined();
      expect(sharedBobTask.isSharedWithMe).toBe(true);
      expect(sharedBobTask.permissions.canEdit).toBe(true);
      expect(sharedBobTask.permissions.canReassign).toBe(false);
      expect(sharedBobTask.permissions.canSoftDelete).toBe(false);

      const daveOwnTask = daveAll.tasks.find((t) => t.title === "Fix mobile navigation drawer overflow")!;
      expect(daveOwnTask.isSharedWithMe).toBe(false);
      expect(daveOwnTask.permissions.canEdit).toBe(true);
      expect(daveOwnTask.permissions.canReassign).toBe(false);
      expect(daveOwnTask.permissions.canSoftDelete).toBe(true);

      // User (Eve) sees only her 2 own tasks
      const eveAll = ctx.tasks.listTasks(eve);
      expect(eveAll.tasks).toHaveLength(2);
      expect(eveAll.tasks.every((t) => t.assignee.id === eve.id)).toBe(true);

      // Deterministic today & overdue buckets for Owner
      const todayBucket = ctx.tasks.listTasks(alice, { bucket: "today" });
      expect(todayBucket.tasks).toHaveLength(4);
      expect(todayBucket.tasks.every((t) => t.dueDate === "2026-12-14" && t.isDueToday)).toBe(true);
      // Today bucket includes completed tasks due today
      expect(todayBucket.tasks.some((t) => t.status === "completed")).toBe(true);

      const overdueBucket = ctx.tasks.listTasks(alice, { bucket: "overdue" });
      expect(overdueBucket.tasks).toHaveLength(3);
      expect(
        overdueBucket.tasks.every(
          (t) => t.dueDate !== null && t.dueDate < "2026-12-14" && t.status !== "completed" && t.isOverdue,
        ),
      ).toBe(true);

      // Status & Member filters
      const daveCompleted = ctx.tasks.listTasks(alice, {
        status: "completed",
        memberId: dave.id,
      });
      expect(daveCompleted.tasks).toHaveLength(1);
      expect(daveCompleted.tasks[0]!.title).toBe("Fix mobile navigation drawer overflow");
    } finally {
      ctx.close();
    }
  });

  it("enforces Role assignment ceilings on create and listAssignableMembers", () => {
    const ctx = createCoreContext(":memory:", {
      clock: fixedClock,
      timeZone: "UTC",
    });

    try {
      const seeded = seedDatabase(ctx);
      const alice = asMember(ctx, seeded.members.find((m) => m.username === "alice")!.apiKey);
      const bob = asMember(ctx, seeded.members.find((m) => m.username === "bob")!.apiKey);
      const carol = asMember(ctx, seeded.members.find((m) => m.username === "carol")!.apiKey);
      const dave = asMember(ctx, seeded.members.find((m) => m.username === "dave")!.apiKey);
      const eve = asMember(ctx, seeded.members.find((m) => m.username === "eve")!.apiKey);

      // Assignable targets per Role
      expect(ctx.tasks.listAssignableMembers(alice).map((m) => m.username).sort()).toEqual([
        "alice",
        "bob",
        "carol",
        "dave",
        "eve",
      ]);
      expect(ctx.tasks.listAssignableMembers(bob).map((m) => m.username).sort()).toEqual([
        "bob",
        "dave",
        "eve",
      ]);
      expect(ctx.tasks.listAssignableMembers(dave).map((m) => m.username)).toEqual(["dave"]);

      // Owner can assign to anyone
      const ownerTask = ctx.tasks.createTask(alice, {
        title: "Owner delegates to Carol",
        assignedId: carol.id,
        priority: "high",
        dueDate: "2026-12-15",
      });
      expect(ownerTask.assignee.id).toBe(carol.id);
      expect(ownerTask.creator.id).toBe(alice.id);
      expect(ownerTask.status).toBe("pending");

      // Manager can assign to self or User
      const mgrSelfTask = ctx.tasks.createTask(bob, {
        title: "Bob self task",
        assignedId: bob.id,
      });
      expect(mgrSelfTask.priority).toBe("medium");
      const mgrUserTask = ctx.tasks.createTask(bob, {
        title: "Bob assigns Eve",
        assignedId: eve.id,
      });
      expect(mgrUserTask.assignee.id).toBe(eve.id);

      // Manager cannot assign to Owner or another Manager
      expect(() =>
        ctx.tasks.createTask(bob, { title: "Bad assign", assignedId: alice.id }),
      ).toThrow(/cannot assign/i);
      expect(() =>
        ctx.tasks.createTask(bob, { title: "Bad assign", assignedId: carol.id }),
      ).toThrow(/cannot assign/i);

      // User can assign only to self
      const userSelfTask = ctx.tasks.createTask(dave, {
        title: "Dave self task",
        assignedId: dave.id,
      });
      expect(userSelfTask.assignee.id).toBe(dave.id);
      expect(() =>
        ctx.tasks.createTask(dave, { title: "Dave assigns Eve", assignedId: eve.id }),
      ).toThrow(/cannot assign/i);

      // Soft-deleted Member cannot be assigned
      ctx.repositories.members.softDelete(eve.id, fixedClock().toISOString());
      expect(() =>
        ctx.tasks.createTask(alice, { title: "Assign deleted", assignedId: eve.id }),
      ).toThrow(/active Member/i);
    } finally {
      ctx.close();
    }
  });

  it("enforces edit, reassign, creator retention, and soft-delete rules", () => {
    const ctx = createCoreContext(":memory:", {
      clock: fixedClock,
      timeZone: "UTC",
    });

    try {
      const seeded = seedDatabase(ctx);
      const alice = asMember(ctx, seeded.members.find((m) => m.username === "alice")!.apiKey);
      const bob = asMember(ctx, seeded.members.find((m) => m.username === "bob")!.apiKey);
      const carol = asMember(ctx, seeded.members.find((m) => m.username === "carol")!.apiKey);
      const dave = asMember(ctx, seeded.members.find((m) => m.username === "dave")!.apiKey);
      const eve = asMember(ctx, seeded.members.find((m) => m.username === "eve")!.apiKey);

      // Creator retention: Bob creates a Task for Dave, then Alice reassigns it to Alice (Owner).
      // Bob (as creator) MUST still be able to view and edit it despite Alice being an Owner.
      const createdByBob = ctx.tasks.createTask(bob, {
        title: "Prepare launch checklist",
        assignedId: dave.id,
      });
      const reassignedToOwner = ctx.tasks.updateTask(alice, createdByBob.id, {
        assignedId: alice.id,
      });
      expect(reassignedToOwner.assignee.id).toBe(alice.id);

      const bobFetched = ctx.tasks.getTask(bob, createdByBob.id);
      expect(bobFetched.permissions.canEdit).toBe(true);
      const bobEdited = ctx.tasks.updateTask(bob, createdByBob.id, {
        status: "in_progress",
      });
      expect(bobEdited.status).toBe("in_progress");

      // Carol (other Manager, not creator) cannot see Alice's task
      expect(() => ctx.tasks.getTask(carol, createdByBob.id)).toThrow(/permission/i);

      // Manager (Bob) can view Carol's task, but cannot edit or soft-delete it
      const carolTask = seeded.tasks.find((t) => t.title === "Publish incident postmortem")!;
      expect(ctx.tasks.getTask(bob, carolTask.id).permissions.canEdit).toBe(false);
      expect(() =>
        ctx.tasks.updateTask(bob, carolTask.id, { status: "completed" }),
      ).toThrow(/permission/i);
      expect(() => ctx.tasks.softDeleteTask(bob, carolTask.id)).toThrow(/permission/i);

      // Manager (Bob) can edit and reassign Dave's User task to Eve, but NOT to Carol or Alice
      const daveTask = seeded.tasks.find((t) => t.title === "Implement CSV export endpoint")!;
      expect(() =>
        ctx.tasks.updateTask(bob, daveTask.id, { assignedId: carol.id }),
      ).toThrow(/cannot reassign/i);
      expect(() =>
        ctx.tasks.updateTask(bob, daveTask.id, { assignedId: alice.id }),
      ).toThrow(/cannot reassign/i);
      const reassignedToEve = ctx.tasks.updateTask(bob, daveTask.id, {
        assignedId: eve.id,
      });
      expect(reassignedToEve.assignee.id).toBe(eve.id);

      // User (Dave) can edit own task, cannot reassign it to Eve
      const daveOwn = seeded.tasks.find((t) => t.title === "Fix mobile navigation drawer overflow")!;
      expect(() =>
        ctx.tasks.updateTask(dave, daveOwn.id, { assignedId: eve.id }),
      ).toThrow(/cannot reassign/i);
      const daveUpdated = ctx.tasks.updateTask(dave, daveOwn.id, { status: "pending" });
      expect(daveUpdated.status).toBe("pending");

      // User (Dave) CANNOT soft-delete a Task assigned to him that was created by a Manager
      // (Implementation Decision: soft-delete is limited to creator, Owner, or Manager for User-assigned Tasks)
      const managerCreatedForDave = ctx.tasks.createTask(bob, {
        title: "Manager-created task for Dave",
        assignedId: dave.id,
      });
      expect(ctx.tasks.getTask(dave, managerCreatedForDave.id).permissions.canSoftDelete).toBe(false);
      expect(() => ctx.tasks.softDeleteTask(dave, managerCreatedForDave.id)).toThrow(/permission/i);

      // Manager (Bob) CANNOT soft-delete a Task assigned to him that was created by an Owner
      const ownerCreatedForBob = ctx.tasks.createTask(alice, {
        title: "Owner-created task for Bob",
        assignedId: bob.id,
      });
      expect(ctx.tasks.getTask(bob, ownerCreatedForBob.id).permissions.canSoftDelete).toBe(false);
      expect(() => ctx.tasks.softDeleteTask(bob, ownerCreatedForBob.id)).toThrow(/permission/i);

      // User (Dave) has Task Share on Bob's task: can edit, cannot soft-delete
      const sharedBobTask = seeded.tasks.find((t) => t.title === "Run sprint retrospective")!;
      const daveEditedShared = ctx.tasks.updateTask(dave, sharedBobTask.id, {
        status: "completed",
      });
      expect(daveEditedShared.status).toBe("completed");
      expect(() => ctx.tasks.softDeleteTask(dave, sharedBobTask.id)).toThrow(/permission/i);

      // Soft-delete by creator removes the task from active queries
      ctx.tasks.softDeleteTask(dave, daveOwn.id);
      expect(() => ctx.tasks.getTask(alice, daveOwn.id)).toThrow(/not found/i);
      expect(ctx.tasks.listTasks(alice).tasks.some((t) => t.id === daveOwn.id)).toBe(false);
    } finally {
      ctx.close();
    }
  });

  it("enforces strict company_id multi-tenant isolation", () => {
    const ctx = createCoreContext(":memory:", {
      clock: fixedClock,
      timeZone: "UTC",
    });

    try {
      const seeded = seedDatabase(ctx);
      const alice = asMember(ctx, seeded.members.find((m) => m.username === "alice")!.apiKey);
      const acmeTask = seeded.tasks[0]!;

      // Create a second isolated Company with its own Owner
      const otherCompany = ctx.repositories.companies.create({
        id: "company-other",
        name: "Other Corp",
        createdAt: fixedClock().toISOString(),
        createdBy: "test",
      });
      const otherOwnerRecord = ctx.repositories.members.create({
        id: "member-other-owner",
        companyId: otherCompany.id,
        name: "Zara Owner",
        username: "zara",
        passwordHash: "unused",
        role: "owner",
        apiKey: "tmcp_other_owner_key",
        createdAt: fixedClock().toISOString(),
        createdBy: "test",
      });
      const zara = asMember(ctx, otherOwnerRecord.apiKey);

      expect(ctx.tasks.listTasks(zara).tasks).toHaveLength(0);
      expect(() => ctx.tasks.getTask(zara, acmeTask.id)).toThrow(/not found/i);
      expect(() =>
        ctx.tasks.updateTask(zara, acmeTask.id, { title: "Cross-tenant tamper" }),
      ).toThrow(/not found/i);
      expect(() => ctx.tasks.softDeleteTask(zara, acmeTask.id)).toThrow(/not found/i);
      expect(() =>
        ctx.tasks.createTask(alice, {
          title: "Cross-tenant assign",
          assignedId: otherOwnerRecord.id,
        }),
      ).toThrow(/active Member in your Company/i);
    } finally {
      ctx.close();
    }
  });

  it("evaluates today and overdue deterministically via the injectable clock", () => {
    let now = new Date("2026-12-14T15:00:00.000Z");
    const ctx = createCoreContext(":memory:", {
      clock: () => now,
      timeZone: "UTC",
    });

    try {
      const seeded = seedDatabase(ctx);
      const alice = asMember(ctx, seeded.members.find((m) => m.username === "alice")!.apiKey);

      const created = ctx.tasks.createTask(alice, {
        title: "Clock-sensitive task",
        assignedId: alice.id,
        dueDate: "2026-12-14",
        status: "pending",
      });

      expect(created.isDueToday).toBe(true);
      expect(created.isOverdue).toBe(false);

      // Advance clock by 1 day -> now 2026-12-15
      now = new Date("2026-12-15T10:00:00.000Z");
      const nextDay = ctx.tasks.getTask(alice, created.id);
      expect(nextDay.isDueToday).toBe(false);
      expect(nextDay.isOverdue).toBe(true);
      expect(
        ctx.tasks.listTasks(alice, { bucket: "overdue" }).tasks.some((t) => t.id === created.id),
      ).toBe(true);

      // Once completed, it is no longer overdue
      const completed = ctx.tasks.updateTask(alice, created.id, { status: "completed" });
      expect(completed.isOverdue).toBe(false);
      expect(
        ctx.tasks.listTasks(alice, { bucket: "overdue" }).tasks.some((t) => t.id === created.id),
      ).toBe(false);
    } finally {
      ctx.close();
    }
  });
});
