import { execFileSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it, afterEach } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import {
  createCoreContext,
  seedDatabase,
  type AuthenticatedMember,
  type CoreContext,
} from "@tasks-mcp/core";
import { createTasksMcpServer, authenticateMcpApiKey } from "../src/server.js";

const FIXED_NOW = new Date("2026-05-12T14:00:00.000Z"); // 2026-05-12 in UTC
const FIXED_TIMEZONE = "UTC";

const contexts: CoreContext[] = [];

afterEach(() => {
  while (contexts.length > 0) {
    contexts.pop()?.close();
  }
});

function setupSeededContext() {
  const ctx = createCoreContext(":memory:", {
    clock: () => FIXED_NOW,
    timeZone: FIXED_TIMEZONE,
  });
  contexts.push(ctx);
  const seeded = seedDatabase(ctx);
  return { ctx, seeded };
}

async function connectAs(ctx: CoreContext, apiKey: string) {
  const actor = authenticateMcpApiKey(ctx, apiKey);
  const server = createTasksMcpServer(ctx, apiKey);
  const client = new Client({ name: "test-client", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport),
  ]);
  return {
    actor,
    client,
    server,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}

function getMemberKey(
  seeded: ReturnType<typeof seedDatabase>,
  username: string,
): string {
  const found = seeded.members.find((m) => m.username === username);
  if (!found) throw new Error(`Seeded member ${username} not found`);
  return found.apiKey;
}

function getMemberActor(
  ctx: CoreContext,
  seeded: ReturnType<typeof seedDatabase>,
  username: string,
): AuthenticatedMember {
  return authenticateMcpApiKey(ctx, getMemberKey(seeded, username));
}

function getTextFromToolResult(result: Record<string, unknown>): string {
  const items = Array.isArray(result.content)
    ? (result.content as Array<{ type: string; text?: string }>)
    : [];
  return items
    .filter((c) => c.type === "text" && typeof c.text === "string")
    .map((c) => c.text)
    .join("\n");
}

describe("MCP Protocol Seam — Resources", () => {
  it("lists and reads todo://company/members for any Role without leaking credentials or API keys", async () => {
    const { ctx, seeded } = setupSeededContext();
    const conn = await connectAs(ctx, getMemberKey(seeded, "dave")); // User role
    try {
      const listed = await conn.client.listResources();
      const uris = listed.resources.map((r) => r.uri);
      expect(uris).toContain("todo://company/members");
      expect(uris).toContain("todo://company/today");

      const result = await conn.client.readResource({
        uri: "todo://company/members",
      });
      expect(result.contents).toHaveLength(1);
      const textContent = result.contents[0];
      expect(textContent && "text" in textContent).toBe(true);
      const payload = JSON.parse((textContent as { text: string }).text) as {
        company: { id: string; name: string };
        members: Array<Record<string, unknown>>;
      };

      expect(payload.company.name).toBe("Acme Corp");
      expect(payload.members).toHaveLength(5);
      expect(payload.members.map((m) => m.name)).toEqual([
        "Alice Owner",
        "Bob Manager",
        "Carol Manager",
        "Dave User",
        "Eve User",
      ]);

      for (const member of payload.members) {
        expect(Object.keys(member).sort()).toEqual(["id", "name", "role"]);
        expect(member).not.toHaveProperty("apiKey");
        expect(member).not.toHaveProperty("passwordHash");
        expect(member).not.toHaveProperty("password");
      }
    } finally {
      await conn.close();
    }
  });

  it("reads todo://company/today with accurate today/overdue buckets, omits empty members, and enforces Role + Task Share visibility", async () => {
    const { ctx, seeded } = setupSeededContext();
    const ownerActor = getMemberActor(ctx, seeded, "alice");
    const daveActor = getMemberActor(ctx, seeded, "dave");

    // Add a Member with only future and undated Tasks to verify omission
    const frank = ctx.members.createMember(ownerActor, {
      name: "Frank User",
      username: "frank",
      password: "password123",
      role: "user",
    });
    ctx.tasks.createTask(ownerActor, {
      title: "Future milestone",
      assignedId: frank.id,
      dueDate: "2026-05-20",
      priority: "low",
    });
    ctx.tasks.createTask(ownerActor, {
      title: "Undated backlog item",
      assignedId: frank.id,
      dueDate: null,
      priority: "low",
    });

    // Completed overdue task must NOT appear in overdue bucket
    ctx.tasks.createTask(daveActor, {
      title: "Already completed yesterday",
      assignedId: daveActor.id,
      dueDate: "2026-05-11",
      status: "completed",
    });

    // Soft-deleted today task must NOT appear
    const deletedTask = ctx.tasks.createTask(ownerActor, {
      title: "Soft-deleted today task",
      assignedId: ownerActor.id,
      dueDate: "2026-05-12",
      priority: "high",
    });
    ctx.tasks.softDeleteTask(ownerActor, deletedTask.id);

    // Owner sees all visible today (including completed) and overdue (non-completed only),
    // excluding future/undated tasks and omitting Frank.
    const ownerConn = await connectAs(ctx, getMemberKey(seeded, "alice"));
    try {
      const res = await ownerConn.client.readResource({
        uri: "todo://company/today",
      });
      const payload = JSON.parse((res.contents[0] as { text: string }).text) as {
        date: string;
        timezone: string;
        members: Array<{
          id: string;
          name: string;
          role: string;
          today: Array<{ title: string; status: string }>;
          overdue: Array<{ title: string; status: string }>;
        }>;
      };

      expect(payload.date).toBe("2026-05-12");
      expect(payload.timezone).toBe("UTC");

      const names = payload.members.map((m) => m.name);
      expect(names).toEqual([
        "Alice Owner",
        "Bob Manager",
        "Carol Manager",
        "Dave User",
        "Eve User",
      ]);
      expect(names).not.toContain("Frank User");

      const aliceBucket = payload.members.find((m) => m.name === "Alice Owner")!;
      expect(aliceBucket.today.map((t) => t.title)).toEqual([
        "Finalize Q1 board deck",
      ]);
      expect(aliceBucket.overdue.map((t) => t.title)).toEqual([
        "Approve annual vendor renewals",
      ]);

      // Dave has both an in_progress and a completed task due today; completed past task excluded from overdue
      const daveBucket = payload.members.find((m) => m.name === "Dave User")!;
      expect(daveBucket.today.map((t) => t.title)).toEqual([
        "Implement CSV export endpoint",
        "Fix mobile navigation drawer overflow",
      ]);
      expect(daveBucket.today[1]?.status).toBe("completed");
      expect(daveBucket.overdue).toEqual([]);

      // Eve has 1 overdue task; her tomorrow task is excluded
      const eveBucket = payload.members.find((m) => m.name === "Eve User")!;
      expect(eveBucket.today).toEqual([]);
      expect(eveBucket.overdue.map((t) => t.title)).toEqual([
        "Write onboarding checklist for new hires",
      ]);
    } finally {
      await ownerConn.close();
    }

    // Manager (Bob) does NOT see Alice's Owner tasks, DOES see Carol (peer Manager), Dave & Eve (Users)
    const managerConn = await connectAs(ctx, getMemberKey(seeded, "bob"));
    try {
      const res = await managerConn.client.readResource({
        uri: "todo://company/today",
      });
      const payload = JSON.parse((res.contents[0] as { text: string }).text) as {
        members: Array<{ name: string }>;
      };
      expect(payload.members.map((m) => m.name)).toEqual([
        "Bob Manager",
        "Carol Manager",
        "Dave User",
        "Eve User",
      ]);
    } finally {
      await managerConn.close();
    }

    // User (Dave) sees his own today tasks PLUS Bob's today task shared with him via Task Share
    const userConn = await connectAs(ctx, getMemberKey(seeded, "dave"));
    try {
      const res = await userConn.client.readResource({
        uri: "todo://company/today",
      });
      const payload = JSON.parse((res.contents[0] as { text: string }).text) as {
        members: Array<{
          name: string;
          today: Array<{ title: string; isSharedWithMe: boolean }>;
          overdue: Array<{ title: string }>;
        }>;
      };
      expect(payload.members.map((m) => m.name)).toEqual([
        "Bob Manager",
        "Dave User",
      ]);
      const bobBucket = payload.members.find((m) => m.name === "Bob Manager")!;
      expect(bobBucket.today).toEqual([
        expect.objectContaining({
          title: "Run sprint retrospective",
          isSharedWithMe: true,
        }),
      ]);
    } finally {
      await userConn.close();
    }
  });
});

describe("MCP Protocol Seam — Tools", () => {
  it("add_task creates Tasks with case-insensitive name resolution, defaults priority to medium, validates strictly with Zod, and enforces Role assignment ceiling", async () => {
    const { ctx, seeded } = setupSeededContext();

    // Owner creates a task for Dave using mixed case and default priority
    const ownerConn = await connectAs(ctx, getMemberKey(seeded, "alice"));
    try {
      const res = await ownerConn.client.callTool({
        name: "add_task",
        arguments: {
          title: "Ship MCP stdio server",
          assignee_name: "  dave user  ",
          due_date: "2026-05-12",
        },
      });
      expect(res.isError).not.toBe(true);
      const parsed = JSON.parse(getTextFromToolResult(res)) as {
        task: {
          id: string;
          title: string;
          priority: string;
          dueDate: string;
          assignee: { name: string };
        };
      };
      expect(parsed.task.title).toBe("Ship MCP stdio server");
      expect(parsed.task.priority).toBe("medium");
      expect(parsed.task.dueDate).toBe("2026-05-12");
      expect(parsed.task.assignee.name).toBe("Dave User");

      // Unknown assignee lists valid active Member names
      const unknownRes = await ownerConn.client.callTool({
        name: "add_task",
        arguments: {
          title: "Ghost task",
          assignee_name: "Nonexistent Person",
        },
      });
      expect(unknownRes.isError).toBe(true);
      const unknownMsg = getTextFromToolResult(unknownRes);
      expect(unknownMsg).toContain("Nonexistent Person");
      expect(unknownMsg).toContain("Alice Owner");
      expect(unknownMsg).toContain("Dave User");

      // Strict Zod validation rejects bad calendar dates, bad priorities, and unknown keys
      const badDateRes = await ownerConn.client.callTool({
        name: "add_task",
        arguments: {
          title: "Bad date task",
          assignee_name: "Dave User",
          due_date: "2026-02-30",
        },
      });
      expect(badDateRes.isError).toBe(true);

      const badPriorityRes = await ownerConn.client.callTool({
        name: "add_task",
        arguments: {
          title: "Bad priority task",
          assignee_name: "Dave User",
          priority: "urgent",
        },
      });
      expect(badPriorityRes.isError).toBe(true);

      const extraKeyRes = await ownerConn.client.callTool({
        name: "add_task",
        arguments: {
          title: "Wrong field name",
          assignee_name: "Dave User",
          dueDate: "2026-05-12",
        },
      });
      expect(extraKeyRes.isError).toBe(true);
    } finally {
      await ownerConn.close();
    }

    // Manager can assign to User, denied for Owner and peer Manager
    const managerConn = await connectAs(ctx, getMemberKey(seeded, "bob"));
    try {
      const okRes = await managerConn.client.callTool({
        name: "add_task",
        arguments: {
          title: "Review PRs",
          assignee_name: "eve user",
          priority: "high",
        },
      });
      expect(okRes.isError).not.toBe(true);

      const deniedOwner = await managerConn.client.callTool({
        name: "add_task",
        arguments: {
          title: "Assign to owner",
          assignee_name: "Alice Owner",
        },
      });
      expect(deniedOwner.isError).toBe(true);
      expect(getTextFromToolResult(deniedOwner)).toMatch(
        /permission|cannot assign/i,
      );

      const deniedPeer = await managerConn.client.callTool({
        name: "add_task",
        arguments: {
          title: "Assign to peer manager",
          assignee_name: "Carol Manager",
        },
      });
      expect(deniedPeer.isError).toBe(true);
    } finally {
      await managerConn.close();
    }

    // User can assign to self, denied for others
    const userConn = await connectAs(ctx, getMemberKey(seeded, "dave"));
    try {
      const selfRes = await userConn.client.callTool({
        name: "add_task",
        arguments: {
          title: "Write unit tests",
          assignee_name: "Dave User",
        },
      });
      expect(selfRes.isError).not.toBe(true);

      const otherRes = await userConn.client.callTool({
        name: "add_task",
        arguments: {
          title: "Push work to Eve",
          assignee_name: "Eve User",
        },
      });
      expect(otherRes.isError).toBe(true);
    } finally {
      await userConn.close();
    }
  });

  it("complete_task enforces edit permissions across Owner, Manager, User (including Task Shares), and validates strictly", async () => {
    const { ctx, seeded } = setupSeededContext();
    const bobSharedTask = seeded.tasks.find(
      (t) => t.title === "Run sprint retrospective",
    )!;
    const carolTask = seeded.tasks.find(
      (t) => t.title === "Publish incident postmortem",
    )!;
    const eveTask = seeded.tasks.find(
      (t) => t.title === "Write onboarding checklist for new hires",
    )!;

    // User Dave CAN complete Bob's task because it is shared with Dave via Task Share
    const daveConn = await connectAs(ctx, getMemberKey(seeded, "dave"));
    try {
      const sharedOk = await daveConn.client.callTool({
        name: "complete_task",
        arguments: { task_id: bobSharedTask.id },
      });
      expect(sharedOk.isError).not.toBe(true);
      const parsed = JSON.parse(getTextFromToolResult(sharedOk)) as {
        task: { id: string; status: string };
      };
      expect(parsed.task.status).toBe("completed");

      // Dave CANNOT complete Eve's unshared task
      const denied = await daveConn.client.callTool({
        name: "complete_task",
        arguments: { task_id: eveTask.id },
      });
      expect(denied.isError).toBe(true);
      expect(getTextFromToolResult(denied)).toMatch(/permission/i);

      // Unknown task ID returns isError: true
      const missing = await daveConn.client.callTool({
        name: "complete_task",
        arguments: { task_id: "00000000-0000-0000-0000-000000000000" },
      });
      expect(missing.isError).toBe(true);
      expect(getTextFromToolResult(missing)).toMatch(/not found/i);

      // Strict Zod validation rejects blank task_id and unknown keys
      const blankId = await daveConn.client.callTool({
        name: "complete_task",
        arguments: { task_id: "   " },
      });
      expect(blankId.isError).toBe(true);

      const extraKey = await daveConn.client.callTool({
        name: "complete_task",
        arguments: { task_id: bobSharedTask.id, unexpected: true },
      });
      expect(extraKey.isError).toBe(true);
    } finally {
      await daveConn.close();
    }

    // Manager Bob CANNOT complete peer Manager Carol's unshared task, CAN complete User Eve's task
    const bobConn = await connectAs(ctx, getMemberKey(seeded, "bob"));
    try {
      const deniedPeer = await bobConn.client.callTool({
        name: "complete_task",
        arguments: { task_id: carolTask.id },
      });
      expect(deniedPeer.isError).toBe(true);

      const okUser = await bobConn.client.callTool({
        name: "complete_task",
        arguments: { task_id: eveTask.id },
      });
      expect(okUser.isError).not.toBe(true);
    } finally {
      await bobConn.close();
    }

    // Owner Alice CAN complete Carol's Manager task
    const ownerConn = await connectAs(ctx, getMemberKey(seeded, "alice"));
    try {
      const okOwner = await ownerConn.client.callTool({
        name: "complete_task",
        arguments: { task_id: carolTask.id },
      });
      expect(okOwner.isError).not.toBe(true);
      const parsed = JSON.parse(getTextFromToolResult(okOwner)) as {
        task: { status: string };
      };
      expect(parsed.task.status).toBe("completed");
    } finally {
      await ownerConn.close();
    }
  });

  it("reassign_task enforces edit and assignment permissions across all Roles, validates strictly, and suggests valid active Members", async () => {
    const { ctx, seeded } = setupSeededContext();
    const daveTask = seeded.tasks.find(
      (t) => t.title === "Implement CSV export endpoint",
    )!;
    const carolTask = seeded.tasks.find(
      (t) => t.title === "Publish incident postmortem",
    )!;

    // User Dave cannot reassign his own task to Eve
    const daveConn = await connectAs(ctx, getMemberKey(seeded, "dave"));
    try {
      const denied = await daveConn.client.callTool({
        name: "reassign_task",
        arguments: { task_id: daveTask.id, new_assignee_name: "Eve User" },
      });
      expect(denied.isError).toBe(true);
      expect(getTextFromToolResult(denied)).toMatch(
        /permission|cannot reassign/i,
      );
    } finally {
      await daveConn.close();
    }

    // Manager Bob can reassign Dave's task to Eve, cannot reassign to Alice (Owner) or edit Carol's task
    const bobConn = await connectAs(ctx, getMemberKey(seeded, "bob"));
    try {
      const deniedOwner = await bobConn.client.callTool({
        name: "reassign_task",
        arguments: { task_id: daveTask.id, new_assignee_name: "Alice Owner" },
      });
      expect(deniedOwner.isError).toBe(true);

      const deniedPeer = await bobConn.client.callTool({
        name: "reassign_task",
        arguments: { task_id: carolTask.id, new_assignee_name: "Eve User" },
      });
      expect(deniedPeer.isError).toBe(true);

      const unknown = await bobConn.client.callTool({
        name: "reassign_task",
        arguments: { task_id: daveTask.id, new_assignee_name: "Ghost Member" },
      });
      expect(unknown.isError).toBe(true);
      expect(getTextFromToolResult(unknown)).toContain("Eve User");

      // Strict Zod validation rejects unknown keys
      const extraKey = await bobConn.client.callTool({
        name: "reassign_task",
        arguments: {
          task_id: daveTask.id,
          new_assignee_name: "Eve User",
          assignee_name: "Eve User",
        },
      });
      expect(extraKey.isError).toBe(true);

      const ok = await bobConn.client.callTool({
        name: "reassign_task",
        arguments: { task_id: daveTask.id, new_assignee_name: "eve user" },
      });
      expect(ok.isError).not.toBe(true);
      const parsed = JSON.parse(getTextFromToolResult(ok)) as {
        task: { assignee: { name: string } };
      };
      expect(parsed.task.assignee.name).toBe("Eve User");
    } finally {
      await bobConn.close();
    }

    // Owner Alice can reassign Carol's Manager task to Bob Manager
    const ownerConn = await connectAs(ctx, getMemberKey(seeded, "alice"));
    try {
      const okOwner = await ownerConn.client.callTool({
        name: "reassign_task",
        arguments: { task_id: carolTask.id, new_assignee_name: "bob manager" },
      });
      expect(okOwner.isError).not.toBe(true);
      const parsed = JSON.parse(getTextFromToolResult(okOwner)) as {
        task: { assignee: { name: string } };
      };
      expect(parsed.task.assignee.name).toBe("Bob Manager");
    } finally {
      await ownerConn.close();
    }
  });

  it("get_tasks_by_member resolves names case-insensitively, validates strictly, enforces visibility/Task Shares, and adds helpful notes", async () => {
    const { ctx, seeded } = setupSeededContext();

    // Owner queries Dave with status_filter = "completed"
    const ownerConn = await connectAs(ctx, getMemberKey(seeded, "alice"));
    try {
      const res = await ownerConn.client.callTool({
        name: "get_tasks_by_member",
        arguments: { member_name: "dave user", status_filter: "completed" },
      });
      expect(res.isError).not.toBe(true);
      const parsed = JSON.parse(getTextFromToolResult(res)) as {
        member: { name: string; role: string };
        tasks: Array<{ title: string; status: string }>;
        note?: string;
      };
      expect(parsed.member.name).toBe("Dave User");
      expect(parsed.tasks.map((t) => t.title)).toEqual([
        "Fix mobile navigation drawer overflow",
      ]);
      expect(parsed.note).toBeUndefined();

      // Unknown member lists valid active Member names
      const unknown = await ownerConn.client.callTool({
        name: "get_tasks_by_member",
        arguments: { member_name: "Nobody Here" },
      });
      expect(unknown.isError).toBe(true);
      expect(getTextFromToolResult(unknown)).toContain("Alice Owner");

      // Strict Zod validation rejects invalid status_filter and unknown key `status`
      const badStatus = await ownerConn.client.callTool({
        name: "get_tasks_by_member",
        arguments: { member_name: "Dave User", status_filter: "archived" },
      });
      expect(badStatus.isError).toBe(true);

      const wrongKey = await ownerConn.client.callTool({
        name: "get_tasks_by_member",
        arguments: { member_name: "Dave User", status: "completed" },
      });
      expect(wrongKey.isError).toBe(true);
    } finally {
      await ownerConn.close();
    }

    // Manager Bob queries Owner Alice -> hidden tasks + helpful visibility note
    const bobConn = await connectAs(ctx, getMemberKey(seeded, "bob"));
    try {
      const res = await bobConn.client.callTool({
        name: "get_tasks_by_member",
        arguments: { member_name: "Alice Owner" },
      });
      expect(res.isError).not.toBe(true);
      const parsed = JSON.parse(getTextFromToolResult(res)) as {
        tasks: Array<{ title: string }>;
        note?: string;
      };
      expect(parsed.tasks).toEqual([]);
      expect(parsed.note).toBeTruthy();
      expect(parsed.note).toMatch(/visibility|shared/i);
    } finally {
      await bobConn.close();
    }

    // User Dave queries Manager Bob -> sees Bob's shared task + helpful visibility note
    const daveConn = await connectAs(ctx, getMemberKey(seeded, "dave"));
    try {
      const res = await daveConn.client.callTool({
        name: "get_tasks_by_member",
        arguments: { member_name: "BOB MANAGER" },
      });
      expect(res.isError).not.toBe(true);
      const parsed = JSON.parse(getTextFromToolResult(res)) as {
        tasks: Array<{ title: string; isSharedWithMe: boolean }>;
        note?: string;
      };
      expect(parsed.tasks).toEqual([
        expect.objectContaining({
          title: "Run sprint retrospective",
          isSharedWithMe: true,
        }),
      ]);
      expect(parsed.note).toBeTruthy();
      expect(parsed.note).toMatch(/visibility|shared/i);
    } finally {
      await daveConn.close();
    }
  });
});

describe("MCP Protocol Seam — Prompt & Auth", () => {
  it("morning_briefing prompt embeds the caller's visibility-scoped today snapshot across Owner, Manager, and User callers", async () => {
    const { ctx, seeded } = setupSeededContext();

    // Owner prompt includes Alice's board deck + overdue vendor renewals
    const ownerConn = await connectAs(ctx, getMemberKey(seeded, "alice"));
    try {
      const listed = await ownerConn.client.listPrompts();
      expect(listed.prompts.map((p) => p.name)).toContain("morning_briefing");

      const prompt = await ownerConn.client.getPrompt({
        name: "morning_briefing",
      });
      expect(prompt.messages.length).toBeGreaterThan(0);
      const text = prompt.messages
        .map((m) => (m.content.type === "text" ? m.content.text : ""))
        .join("\n");

      expect(text).toContain("2026-05-12");
      expect(text).toContain("Finalize Q1 board deck");
      expect(text).toContain("Approve annual vendor renewals");
      expect(text).toMatch(/concise/i);
      expect(text).toMatch(/encouraging/i);
      expect(text).toMatch(/overdue/i);
      expect(text).toMatch(/high-priority/i);
    } finally {
      await ownerConn.close();
    }

    // Manager Bob prompt includes Carol's overdue postmortem & Dave/Eve tasks, NOT Alice's Owner tasks
    const managerConn = await connectAs(ctx, getMemberKey(seeded, "bob"));
    try {
      const prompt = await managerConn.client.getPrompt({
        name: "morning_briefing",
      });
      const text = prompt.messages
        .map((m) => (m.content.type === "text" ? m.content.text : ""))
        .join("\n");

      expect(text).toContain("Publish incident postmortem");
      expect(text).toContain("Implement CSV export endpoint");
      expect(text).not.toContain("Finalize Q1 board deck");
    } finally {
      await managerConn.close();
    }

    // User Dave prompt includes Dave's tasks + Bob's shared task, NOT Alice's or Carol's
    const daveConn = await connectAs(ctx, getMemberKey(seeded, "dave"));
    try {
      const prompt = await daveConn.client.getPrompt({
        name: "morning_briefing",
      });
      const text = prompt.messages
        .map((m) => (m.content.type === "text" ? m.content.text : ""))
        .join("\n");

      expect(text).toContain("Implement CSV export endpoint");
      expect(text).toContain("Run sprint retrospective");
      expect(text).not.toContain("Finalize Q1 board deck");
      expect(text).not.toContain("Publish incident postmortem");
    } finally {
      await daveConn.close();
    }
  });

  it("rejects missing, invalid, and soft-deleted Member keys both at startup and mid-session", async () => {
    const { ctx, seeded } = setupSeededContext();
    const ownerActor = getMemberActor(ctx, seeded, "alice");
    const eve = seeded.members.find((m) => m.username === "eve")!;

    expect(() => authenticateMcpApiKey(ctx, undefined)).toThrow(
      /TASKS_API_KEY/i,
    );
    expect(() => authenticateMcpApiKey(ctx, "   ")).toThrow(/TASKS_API_KEY/i);
    expect(() => authenticateMcpApiKey(ctx, "invalid-key")).toThrow(
      /invalid|inactive|revoked/i,
    );

    // Connect as active Eve, then soft-delete Eve mid-session -> subsequent calls immediately rejected
    const eveConn = await connectAs(ctx, eve.apiKey);
    try {
      ctx.members.softDeleteMember(ownerActor, eve.id);

      const toolRes = await eveConn.client.callTool({
        name: "get_tasks_by_member",
        arguments: { member_name: "Eve User" },
      });
      expect(toolRes.isError).toBe(true);
      expect(getTextFromToolResult(toolRes)).toMatch(
        /invalid|inactive|revoked/i,
      );

      await expect(
        eveConn.client.readResource({ uri: "todo://company/today" }),
      ).rejects.toThrow(/invalid|inactive|revoked/i);
    } finally {
      await eveConn.close();
    }

    expect(() => authenticateMcpApiKey(ctx, eve.apiKey)).toThrow(
      /invalid|inactive|revoked/i,
    );
  });

  it("stdio entrypoint fails fast with a clear error when TASKS_API_KEY is missing", () => {
    const repoRoot = path.resolve(import.meta.dirname, "../../..");
    const stdioPath = path.resolve(repoRoot, "apps/mcp/src/stdio.ts");
    const tsxBin = path.resolve(repoRoot, "node_modules/.bin/tsx");
    const env = { ...process.env };
    delete env.TASKS_API_KEY;

    let exitStatus: number | null = null;
    let stderr = "";
    try {
      execFileSync(tsxBin, [stdioPath], {
        cwd: repoRoot,
        env,
        stdio: ["pipe", "pipe", "pipe"],
        encoding: "utf8",
      });
    } catch (error) {
      const execErr = error as { status?: number | null; stderr?: string };
      exitStatus = execErr.status ?? null;
      stderr = execErr.stderr ?? "";
    }

    expect(exitStatus).toBe(1);
    expect(stderr).toMatch(/TASKS_API_KEY/i);
  });
});

describe("MCP Protocol Seam — Sharing & Task Updates (Ticket 07)", () => {
  it("share_task shares an editable Task case-insensitively, is idempotent, suggests valid names, and enforces edit permissions", async () => {
    const { ctx, seeded } = setupSeededContext();
    const aliceTask = seeded.tasks.find(
      (t) => t.title === "Finalize Q1 board deck",
    )!;
    const carolTask = seeded.tasks.find(
      (t) => t.title === "Publish incident postmortem",
    )!;

    const aliceConn = await connectAs(ctx, getMemberKey(seeded, "alice"));
    const daveConn = await connectAs(ctx, getMemberKey(seeded, "dave"));
    const bobConn = await connectAs(ctx, getMemberKey(seeded, "bob"));

    try {
      // Alice shares her Owner task with Dave (case-insensitive)
      const sharedRes = await aliceConn.client.callTool({
        name: "share_task",
        arguments: {
          task_id: aliceTask.id,
          member_name: "dave user",
        },
      });
      expect(sharedRes.isError).not.toBe(true);
      const sharedPayload = JSON.parse(getTextFromToolResult(sharedRes)) as {
        created: boolean;
        share: { taskId: string; sharedWith: { name: string } };
      };
      expect(sharedPayload.created).toBe(true);
      expect(sharedPayload.share.taskId).toBe(aliceTask.id);
      expect(sharedPayload.share.sharedWith.name).toBe("Dave User");

      // Re-sharing the same task with Dave is idempotent
      const repeatRes = await aliceConn.client.callTool({
        name: "share_task",
        arguments: {
          task_id: aliceTask.id,
          member_name: "Dave User",
        },
      });
      expect(repeatRes.isError).not.toBe(true);
      const repeatPayload = JSON.parse(getTextFromToolResult(repeatRes)) as {
        created: boolean;
      };
      expect(repeatPayload.created).toBe(false);

      // Dave can now see Alice's shared task via get_tasks_by_member
      const daveLookup = await daveConn.client.callTool({
        name: "get_tasks_by_member",
        arguments: { member_name: "Alice Owner" },
      });
      expect(daveLookup.isError).not.toBe(true);
      const daveLookupData = JSON.parse(getTextFromToolResult(daveLookup)) as {
        tasks: Array<{ id: string; isSharedWithMe: boolean }>;
      };
      expect(daveLookupData.tasks).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: aliceTask.id, isSharedWithMe: true }),
        ]),
      );

      // Unknown member name returns LLM-friendly error listing active Members
      const unknownRes = await aliceConn.client.callTool({
        name: "share_task",
        arguments: {
          task_id: aliceTask.id,
          member_name: "Ghost Person",
        },
      });
      expect(unknownRes.isError).toBe(true);
      expect(getTextFromToolResult(unknownRes)).toContain("Dave User");

      // Bob (Manager) cannot share Carol's (peer Manager) view-only task
      const forbiddenRes = await bobConn.client.callTool({
        name: "share_task",
        arguments: {
          task_id: carolTask.id,
          member_name: "Dave User",
        },
      });
      expect(forbiddenRes.isError).toBe(true);
      expect(getTextFromToolResult(forbiddenRes)).toMatch(/permission denied/i);
    } finally {
      await aliceConn.close();
      await daveConn.close();
      await bobConn.close();
    }
  });

  it("update_task sets status to pending, appends/sets description, validates inputs, and enforces edit permissions", async () => {
    const { ctx, seeded } = setupSeededContext();
    const daveCompletedTask = seeded.tasks.find(
      (t) => t.title === "Fix mobile navigation drawer overflow",
    )!;
    const carolTask = seeded.tasks.find(
      (t) => t.title === "Publish incident postmortem",
    )!;

    const daveConn = await connectAs(ctx, getMemberKey(seeded, "dave"));
    const bobConn = await connectAs(ctx, getMemberKey(seeded, "bob"));

    try {
      // Reset completed task back to pending AND append to its description
      const updateRes = await daveConn.client.callTool({
        name: "update_task",
        arguments: {
          task_id: daveCompletedTask.id,
          status: "pending",
          append_description: "Reopened after Safari iOS testing.",
        },
      });
      expect(updateRes.isError).not.toBe(true);
      const updated = JSON.parse(getTextFromToolResult(updateRes)) as {
        task: { status: string; description: string };
      };
      expect(updated.task.status).toBe("pending");
      expect(updated.task.description).toBe(
        "Ensure drawer scrolls cleanly on small viewports.\nReopened after Safari iOS testing.",
      );

      // Replace description directly
      const replaceRes = await daveConn.client.callTool({
        name: "update_task",
        arguments: {
          task_id: daveCompletedTask.id,
          description: "Fresh description only.",
        },
      });
      expect(replaceRes.isError).not.toBe(true);
      const replaced = JSON.parse(getTextFromToolResult(replaceRes)) as {
        task: { description: string };
      };
      expect(replaced.task.description).toBe("Fresh description only.");

      // Missing all update fields -> isError
      const emptyRes = await daveConn.client.callTool({
        name: "update_task",
        arguments: { task_id: daveCompletedTask.id },
      });
      expect(emptyRes.isError).toBe(true);

      // Supplying both description and append_description -> isError
      const conflictRes = await daveConn.client.callTool({
        name: "update_task",
        arguments: {
          task_id: daveCompletedTask.id,
          description: "a",
          append_description: "b",
        },
      });
      expect(conflictRes.isError).toBe(true);

      // Bob (Manager) cannot update Carol's (peer Manager) task
      const forbiddenRes = await bobConn.client.callTool({
        name: "update_task",
        arguments: {
          task_id: carolTask.id,
          status: "pending",
        },
      });
      expect(forbiddenRes.isError).toBe(true);
      expect(getTextFromToolResult(forbiddenRes)).toMatch(/permission denied/i);

      // add_task accepts optional description
      const createdRes = await daveConn.client.callTool({
        name: "add_task",
        arguments: {
          title: "Document deployment checklist",
          assignee_name: "Dave User",
          description: "Include Caddy and Nginx examples.",
        },
      });
      expect(createdRes.isError).not.toBe(true);
      const created = JSON.parse(getTextFromToolResult(createdRes)) as {
        task: { description: string | null };
      };
      expect(created.task.description).toBe("Include Caddy and Nginx examples.");
    } finally {
      await daveConn.close();
      await bobConn.close();
    }
  });
});
