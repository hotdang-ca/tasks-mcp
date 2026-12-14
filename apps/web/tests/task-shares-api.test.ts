import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createCoreContext,
  DEFAULT_SEED_PASSWORD,
  seedDatabase,
  type CoreContext,
  type TaskShareView,
  type TaskView,
} from "@tasks-mcp/core";
import { setCoreContextForTests } from "@/lib/core";
import { POST as loginPost } from "@/app/api/auth/login/route";
import {
  GET as taskByIdGet,
  PATCH as taskByIdPatch,
} from "@/app/api/tasks/[id]/route";
import {
  GET as sharesGet,
  POST as sharesPost,
} from "@/app/api/tasks/[id]/shares/route";
import { DELETE as shareByIdDelete } from "@/app/api/tasks/[id]/shares/[shareId]/route";

function extractCookieValue(
  setCookieHeader: string | null,
  name: string,
): string | null {
  if (!setCookieHeader) return null;
  const match = setCookieHeader.match(new RegExp(`${name}=([^;]+)`));
  return match?.[1] ?? null;
}

function taskParams(id: string) {
  return { params: Promise.resolve({ id }) };
}

function shareParams(id: string, shareId: string) {
  return { params: Promise.resolve({ id, shareId }) };
}

describe("Web HTTP API Seam: /api/tasks/[id]/shares", () => {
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

  it("supports granting, listing, edit override, idempotent re-share, and revoking Task Shares over HTTP", async () => {
    const seeded = seedDatabase(ctx);
    const alice = seeded.members.find((m) => m.username === "alice")!; // owner
    const bob = seeded.members.find((m) => m.username === "bob")!; // manager
    const eve = seeded.members.find((m) => m.username === "eve")!; // user

    const aliceActor = ctx.auth.authenticateApiKey(alice.apiKey)!;
    const aliceTask = ctx.tasks
      .listTasks(aliceActor)
      .tasks.find((t) => t.assignee.id === alice.id)!;

    // Unauthenticated requests are rejected with 401
    const unauthGet = await sharesGet(
      new Request(`http://localhost:3000/api/tasks/${aliceTask.id}/shares`),
      taskParams(aliceTask.id),
    );
    expect(unauthGet.status).toBe(401);

    const unauthPost = await sharesPost(
      new Request(`http://localhost:3000/api/tasks/${aliceTask.id}/shares`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sharedWithId: eve.id }),
      }),
      taskParams(aliceTask.id),
    );
    expect(unauthPost.status).toBe(401);

    const unauthDelete = await shareByIdDelete(
      new Request(
        `http://localhost:3000/api/tasks/${aliceTask.id}/shares/some-share`,
        { method: "DELETE" },
      ),
      shareParams(aliceTask.id, "some-share"),
    );
    expect(unauthDelete.status).toBe(401);

    // Session cookie auth works on share routes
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
    const cookieListRes = await sharesGet(
      new Request(`http://localhost:3000/api/tasks/${aliceTask.id}/shares`, {
        headers: { cookie: `tasks_session=${sessionToken}` },
      }),
      taskParams(aliceTask.id),
    );
    expect(cookieListRes.status).toBe(200);

    // Owner shares her task with User (Eve) -> 201
    const grantRes = await sharesPost(
      new Request(`http://localhost:3000/api/tasks/${aliceTask.id}/shares`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${alice.apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ sharedWithId: eve.id }),
      }),
      taskParams(aliceTask.id),
    );
    expect(grantRes.status).toBe(201);
    const grantBody = (await grantRes.json()) as {
      share: TaskShareView;
      created: boolean;
    };
    expect(grantBody.created).toBe(true);
    expect(grantBody.share.sharedWith.id).toBe(eve.id);

    // Idempotent re-share -> 200 with same share id
    const dupRes = await sharesPost(
      new Request(`http://localhost:3000/api/tasks/${aliceTask.id}/shares`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${alice.apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ sharedWithId: eve.id }),
      }),
      taskParams(aliceTask.id),
    );
    expect(dupRes.status).toBe(200);
    const dupBody = (await dupRes.json()) as {
      share: TaskShareView;
      created: boolean;
    };
    expect(dupBody.created).toBe(false);
    expect(dupBody.share.id).toBe(grantBody.share.id);

    // List shares -> 200
    const listRes = await sharesGet(
      new Request(`http://localhost:3000/api/tasks/${aliceTask.id}/shares`, {
        headers: { authorization: `Bearer ${alice.apiKey}` },
      }),
      taskParams(aliceTask.id),
    );
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { shares: TaskShareView[] };
    expect(listBody.shares).toHaveLength(1);
    expect(listBody.shares[0]!.id).toBe(grantBody.share.id);

    // Recipient (Eve) can now view and edit Owner's shared Task
    const eveEditRes = await taskByIdPatch(
      new Request(`http://localhost:3000/api/tasks/${aliceTask.id}`, {
        method: "PATCH",
        headers: {
          authorization: `Bearer ${eve.apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ status: "in_progress" }),
      }),
      taskParams(aliceTask.id),
    );
    expect(eveEditRes.status).toBe(200);
    const eveEditBody = (await eveEditRes.json()) as { task: TaskView };
    expect(eveEditBody.task.status).toBe("in_progress");
    expect(eveEditBody.task.isSharedWithMe).toBe(true);

    // Manager (Bob) still cannot view or share Alice's task -> 403
    const bobShareRes = await sharesPost(
      new Request(`http://localhost:3000/api/tasks/${aliceTask.id}/shares`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${bob.apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ sharedWithId: bob.id }),
      }),
      taskParams(aliceTask.id),
    );
    expect(bobShareRes.status).toBe(403);

    // Revoke share -> 200 and Eve immediately loses access (403)
    const revokeRes = await shareByIdDelete(
      new Request(
        `http://localhost:3000/api/tasks/${aliceTask.id}/shares/${grantBody.share.id}`,
        {
          method: "DELETE",
          headers: { authorization: `Bearer ${alice.apiKey}` },
        },
      ),
      shareParams(aliceTask.id, grantBody.share.id),
    );
    expect(revokeRes.status).toBe(200);

    const eveAfterRevoke = await taskByIdGet(
      new Request(`http://localhost:3000/api/tasks/${aliceTask.id}`, {
        headers: { authorization: `Bearer ${eve.apiKey}` },
      }),
      taskParams(aliceTask.id),
    );
    expect(eveAfterRevoke.status).toBe(403);

    // Revoking again -> 404
    const revokeAgain = await shareByIdDelete(
      new Request(
        `http://localhost:3000/api/tasks/${aliceTask.id}/shares/${grantBody.share.id}`,
        {
          method: "DELETE",
          headers: { authorization: `Bearer ${alice.apiKey}` },
        },
      ),
      shareParams(aliceTask.id, grantBody.share.id),
    );
    expect(revokeAgain.status).toBe(404);
  });

  it("rejects unauthorized share attempts (403) and cross-Company or invalid share payloads (400)", async () => {
    const seeded = seedDatabase(ctx);
    const alice = seeded.members.find((m) => m.username === "alice")!; // owner
    const bob = seeded.members.find((m) => m.username === "bob")!; // manager
    const carol = seeded.members.find((m) => m.username === "carol")!; // manager
    const dave = seeded.members.find((m) => m.username === "dave")!; // user
    const eve = seeded.members.find((m) => m.username === "eve")!; // user

    const carolActor = ctx.auth.authenticateApiKey(carol.apiKey)!;
    const carolTask = ctx.tasks
      .listTasks(carolActor)
      .tasks.find((t) => t.assignee.id === carol.id)!;

    const existingShare = ctx.tasks.shareTask(carolActor, carolTask.id, {
      sharedWithId: dave.id,
    }).share;

    // View-only Manager (Bob) can GET shares (200), but POST and DELETE are 403
    const bobListRes = await sharesGet(
      new Request(`http://localhost:3000/api/tasks/${carolTask.id}/shares`, {
        headers: { authorization: `Bearer ${bob.apiKey}` },
      }),
      taskParams(carolTask.id),
    );
    expect(bobListRes.status).toBe(200);

    const bobPostRes = await sharesPost(
      new Request(`http://localhost:3000/api/tasks/${carolTask.id}/shares`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${bob.apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ sharedWithId: eve.id }),
      }),
      taskParams(carolTask.id),
    );
    expect(bobPostRes.status).toBe(403);

    const bobDeleteRes = await shareByIdDelete(
      new Request(
        `http://localhost:3000/api/tasks/${carolTask.id}/shares/${existingShare.id}`,
        {
          method: "DELETE",
          headers: { authorization: `Bearer ${bob.apiKey}` },
        },
      ),
      shareParams(carolTask.id, existingShare.id),
    );
    expect(bobDeleteRes.status).toBe(403);

    // Cross-Company recipient -> 400
    const otherCompany = ctx.repositories.companies.create({
      id: "company-other",
      name: "Other Corp",
      createdAt: "2026-12-14T15:00:00.000Z",
      createdBy: null,
    });
    const otherMember = ctx.repositories.members.create({
      id: "member-other",
      companyId: otherCompany.id,
      name: "Zara",
      username: "zara",
      passwordHash: "unused",
      role: "owner",
      apiKey: "key-zara-other",
      createdAt: "2026-12-14T15:00:00.000Z",
      createdBy: null,
    });

    const crossCompanyRes = await sharesPost(
      new Request(`http://localhost:3000/api/tasks/${carolTask.id}/shares`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${alice.apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ sharedWithId: otherMember.id }),
      }),
      taskParams(carolTask.id),
    );
    expect(crossCompanyRes.status).toBe(400);

    // Invalid JSON body -> 400
    const invalidJsonRes = await sharesPost(
      new Request(`http://localhost:3000/api/tasks/${carolTask.id}/shares`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${alice.apiKey}`,
          "content-type": "application/json",
        },
        body: "{bad-json",
      }),
      taskParams(carolTask.id),
    );
    expect(invalidJsonRes.status).toBe(400);
  });
});
