import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createCoreContext,
  seedDatabase,
  DEFAULT_SEED_PASSWORD,
  type CoreContext,
  type TaskView,
} from "@tasks-mcp/core";
import { setCoreContextForTests } from "@/lib/core";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { GET as tasksGet, POST as tasksPost } from "@/app/api/tasks/route";
import {
  GET as taskByIdGet,
  PATCH as taskByIdPatch,
  DELETE as taskByIdDelete,
} from "@/app/api/tasks/[id]/route";

function extractCookieValue(
  setCookieHeader: string | null,
  name: string,
): string | null {
  if (!setCookieHeader) return null;
  const match = setCookieHeader.match(new RegExp(`${name}=([^;]+)`));
  return match?.[1] ?? null;
}

function routeParams(id: string) {
  return { params: Promise.resolve({ id }) };
}

describe("Web HTTP API Seam: /api/tasks & /api/tasks/[id]", () => {
  let ctx: CoreContext;

  beforeEach(() => {
    ctx = createCoreContext(":memory:", {
      clock: () => new Date("2026-12-14T15:00:00.000Z"),
      timeZone: "UTC",
    });
    setCoreContextForTests(ctx);
  });

  afterEach(() => {
    setCoreContextForTests(null);
    ctx.close();
  });

  it("rejects unauthenticated requests with 401 and supports both session cookie and Bearer API-key auth", async () => {
    const seeded = seedDatabase(ctx);
    const alice = seeded.members.find((m) => m.username === "alice")!;

    // Unauthenticated
    const unauth = await tasksGet(new Request("http://localhost:3000/api/tasks"));
    expect(unauth.status).toBe(401);

    // Bearer API key
    const bearerRes = await tasksGet(
      new Request("http://localhost:3000/api/tasks?bucket=today", {
        headers: { authorization: `Bearer ${alice.apiKey}` },
      }),
    );
    expect(bearerRes.status).toBe(200);
    const bearerBody = (await bearerRes.json()) as {
      today: string;
      tasks: TaskView[];
    };
    expect(bearerBody.today).toBe("2026-12-14");
    expect(bearerBody.tasks).toHaveLength(4);

    // Session cookie
    const loginRes = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          username: "alice",
          password: DEFAULT_SEED_PASSWORD,
        }),
      }),
    );
    const sessionToken = extractCookieValue(
      loginRes.headers.get("set-cookie"),
      "tasks_session",
    );
    const cookieRes = await tasksGet(
      new Request("http://localhost:3000/api/tasks?bucket=overdue", {
        headers: { cookie: `tasks_session=${sessionToken}` },
      }),
    );
    expect(cookieRes.status).toBe(200);
    const cookieBody = (await cookieRes.json()) as { tasks: TaskView[] };
    expect(cookieBody.tasks).toHaveLength(3);

    // status and memberId query filters
    const dave = seeded.members.find((m) => m.username === "dave")!;
    const filteredRes = await tasksGet(
      new Request(
        `http://localhost:3000/api/tasks?status=completed&memberId=${dave.id}`,
        {
          headers: { authorization: `Bearer ${alice.apiKey}` },
        },
      ),
    );
    expect(filteredRes.status).toBe(200);
    const filteredBody = (await filteredRes.json()) as { tasks: TaskView[] };
    expect(filteredBody.tasks).toHaveLength(1);
    expect(filteredBody.tasks[0]!.title).toBe(
      "Fix mobile navigation drawer overflow",
    );
  });

  it("supports full CRUD lifecycle and returns 400, 403, and 404 appropriately", async () => {
    const seeded = seedDatabase(ctx);
    const alice = seeded.members.find((m) => m.username === "alice")!;
    const bob = seeded.members.find((m) => m.username === "bob")!;
    const carol = seeded.members.find((m) => m.username === "carol")!;
    const dave = seeded.members.find((m) => m.username === "dave")!;

    // 400 on invalid query filter
    const badFilter = await tasksGet(
      new Request("http://localhost:3000/api/tasks?bucket=next-year", {
        headers: { authorization: `Bearer ${alice.apiKey}` },
      }),
    );
    expect(badFilter.status).toBe(400);

    // 400 on missing required fields on create
    const badCreate = await tasksPost(
      new Request("http://localhost:3000/api/tasks", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${bob.apiKey}`,
        },
        body: JSON.stringify({ title: "" }),
      }),
    );
    expect(badCreate.status).toBe(400);

    // 403 when Manager tries to assign a new Task to an Owner
    const forbiddenCreate = await tasksPost(
      new Request("http://localhost:3000/api/tasks", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${bob.apiKey}`,
        },
        body: JSON.stringify({
          title: "Disallowed assignment",
          assignedId: alice.id,
        }),
      }),
    );
    expect(forbiddenCreate.status).toBe(403);

    // 201 when Manager creates a Task assigned to a User
    const createdRes = await tasksPost(
      new Request("http://localhost:3000/api/tasks", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${bob.apiKey}`,
        },
        body: JSON.stringify({
          title: "Draft Q1 release notes",
          description: "Include API changelog",
          assignedId: dave.id,
          priority: "high",
          dueDate: "2026-12-14",
        }),
      }),
    );
    expect(createdRes.status).toBe(201);
    const { task: created } = (await createdRes.json()) as { task: TaskView };
    expect(created.title).toBe("Draft Q1 release notes");
    expect(created.assignee.id).toBe(dave.id);

    // GET /api/tasks/:id returns 200 for authorized viewer
    const getOk = await taskByIdGet(
      new Request(`http://localhost:3000/api/tasks/${created.id}`, {
        headers: { authorization: `Bearer ${dave.apiKey}` },
      }),
      routeParams(created.id),
    );
    expect(getOk.status).toBe(200);

    // GET /api/tasks/:id returns 403 for hidden Owner Task requested by Manager
    const aliceTask = seeded.tasks.find((t) => t.title === "Finalize Q1 board deck")!;
    const getForbidden = await taskByIdGet(
      new Request(`http://localhost:3000/api/tasks/${aliceTask.id}`, {
        headers: { authorization: `Bearer ${bob.apiKey}` },
      }),
      routeParams(aliceTask.id),
    );
    expect(getForbidden.status).toBe(403);

    // PATCH /api/tasks/:id returns 403 when Manager edits another Manager's task
    const carolTask = seeded.tasks.find((t) => t.title === "Publish incident postmortem")!;
    const patchForbidden = await taskByIdPatch(
      new Request(`http://localhost:3000/api/tasks/${carolTask.id}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${bob.apiKey}`,
        },
        body: JSON.stringify({ status: "completed" }),
      }),
      routeParams(carolTask.id),
    );
    expect(patchForbidden.status).toBe(403);

    // PATCH /api/tasks/:id returns 403 when User attempts to reassign own Task
    const userReassign = await taskByIdPatch(
      new Request(`http://localhost:3000/api/tasks/${created.id}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${dave.apiKey}`,
        },
        body: JSON.stringify({ assignedId: carol.id }),
      }),
      routeParams(created.id),
    );
    expect(userReassign.status).toBe(403);

    // PATCH /api/tasks/:id returns 200 when User completes own Task
    const patchOk = await taskByIdPatch(
      new Request(`http://localhost:3000/api/tasks/${created.id}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${dave.apiKey}`,
        },
        body: JSON.stringify({ status: "completed" }),
      }),
      routeParams(created.id),
    );
    expect(patchOk.status).toBe(200);
    const { task: patched } = (await patchOk.json()) as { task: TaskView };
    expect(patched.status).toBe("completed");

    // DELETE /api/tasks/:id soft-deletes the Task, then subsequent GET returns 404
    const deleteOk = await taskByIdDelete(
      new Request(`http://localhost:3000/api/tasks/${created.id}`, {
        method: "DELETE",
        headers: { authorization: `Bearer ${bob.apiKey}` },
      }),
      routeParams(created.id),
    );
    expect(deleteOk.status).toBe(200);

    const getAfterDelete = await taskByIdGet(
      new Request(`http://localhost:3000/api/tasks/${created.id}`, {
        headers: { authorization: `Bearer ${alice.apiKey}` },
      }),
      routeParams(created.id),
    );
    expect(getAfterDelete.status).toBe(404);
  });
});
