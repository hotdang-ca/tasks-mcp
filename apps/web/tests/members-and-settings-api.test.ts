import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createCoreContext,
  DEFAULT_SEED_PASSWORD,
  seedDatabase,
  type CoreContext,
  type MemberSummary,
} from "@tasks-mcp/core";
import { setCoreContextForTests } from "@/lib/core";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { GET as membersGet, POST as membersPost } from "@/app/api/members/route";
import {
  DELETE as memberByIdDelete,
  PATCH as memberByIdPatch,
} from "@/app/api/members/[id]/route";
import { POST as memberResetPasswordPost } from "@/app/api/members/[id]/reset-password/route";
import { POST as memberRotateApiKeyPost } from "@/app/api/members/[id]/rotate-api-key/route";
import { POST as changePasswordPost } from "@/app/api/auth/change-password/route";
import { GET as ownApiKeyGet } from "@/app/api/auth/api-key/route";
import { POST as rotateOwnApiKeyPost } from "@/app/api/auth/rotate-api-key/route";

function extractCookieValue(
  setCookieHeader: string | null,
  name: string,
): string | null {
  if (!setCookieHeader) return null;
  const match = setCookieHeader.match(new RegExp(`${name}=([^;]+)`));
  return match?.[1] ?? null;
}

function memberParams(id: string) {
  return { params: Promise.resolve({ id }) };
}

describe("Web HTTP API Seam: /api/members & /api/auth account settings", () => {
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

  it("allows all Roles to read GET /api/members without secrets, and enforces Owner-only 403 on mutations", async () => {
    const seeded = seedDatabase(ctx);
    const alice = seeded.members.find((m) => m.username === "alice")!;
    const bob = seeded.members.find((m) => m.username === "bob")!;
    const dave = seeded.members.find((m) => m.username === "dave")!;

    // Unauthenticated returns 401
    const unauth = await membersGet(new Request("http://localhost:3000/api/members"));
    expect(unauth.status).toBe(401);

    // Owner, Manager, and User can all read directory without secrets
    for (const actor of [alice, bob, dave]) {
      const res = await membersGet(
        new Request("http://localhost:3000/api/members", {
          headers: { authorization: `Bearer ${actor.apiKey}` },
        }),
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as { members: MemberSummary[] };
      expect(body.members).toHaveLength(5);
      for (const m of body.members) {
        expect("passwordHash" in m).toBe(false);
        expect("apiKey" in m).toBe(false);
      }
    }

    // Manager & User get 403 on all Member admin endpoints
    for (const nonOwner of [bob, dave]) {
      const authHeader = {
        authorization: `Bearer ${nonOwner.apiKey}`,
        "content-type": "application/json",
      };

      const createRes = await membersPost(
        new Request("http://localhost:3000/api/members", {
          method: "POST",
          headers: authHeader,
          body: JSON.stringify({
            name: "Blocked",
            username: "blocked",
            password: "password123",
            role: "user",
          }),
        }),
      );
      expect(createRes.status).toBe(403);

      const patchRes = await memberByIdPatch(
        new Request(`http://localhost:3000/api/members/${dave.id}`, {
          method: "PATCH",
          headers: authHeader,
          body: JSON.stringify({ name: "Nope" }),
        }),
        memberParams(dave.id),
      );
      expect(patchRes.status).toBe(403);

      const resetRes = await memberResetPasswordPost(
        new Request(`http://localhost:3000/api/members/${dave.id}/reset-password`, {
          method: "POST",
          headers: authHeader,
          body: JSON.stringify({ newPassword: "newpassword123" }),
        }),
        memberParams(dave.id),
      );
      expect(resetRes.status).toBe(403);

      const rotateRes = await memberRotateApiKeyPost(
        new Request(`http://localhost:3000/api/members/${dave.id}/rotate-api-key`, {
          method: "POST",
          headers: { authorization: `Bearer ${nonOwner.apiKey}` },
        }),
        memberParams(dave.id),
      );
      expect(rotateRes.status).toBe(403);

      const deleteRes = await memberByIdDelete(
        new Request(`http://localhost:3000/api/members/${dave.id}`, {
          method: "DELETE",
          headers: { authorization: `Bearer ${nonOwner.apiKey}` },
        }),
        memberParams(dave.id),
      );
      expect(deleteRes.status).toBe(403);
    }
  });

  it("supports Owner Member CRUD, password reset, API key rotation, and self-delete/last-Owner guards over HTTP", async () => {
    const seeded = seedDatabase(ctx);
    const alice = seeded.members.find((m) => m.username === "alice")!;
    const dave = seeded.members.find((m) => m.username === "dave")!;

    const ownerHeaders = {
      authorization: `Bearer ${alice.apiKey}`,
      "content-type": "application/json",
    };

    // Create Member
    const createRes = await membersPost(
      new Request("http://localhost:3000/api/members", {
        method: "POST",
        headers: ownerHeaders,
        body: JSON.stringify({
          name: "Frank Created",
          username: "frank",
          password: "frankpassword1",
          role: "user",
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    const createdBody = (await createRes.json()) as { member: MemberSummary };
    expect(createdBody.member.username).toBe("frank");
    expect(createdBody.member.role).toBe("user");

    // Duplicate username -> 400
    const dupRes = await membersPost(
      new Request("http://localhost:3000/api/members", {
        method: "POST",
        headers: ownerHeaders,
        body: JSON.stringify({
          name: "Frank Two",
          username: "frank",
          password: "frankpassword1",
          role: "user",
        }),
      }),
    );
    expect(dupRes.status).toBe(400);

    // Update Member name & role
    const patchRes = await memberByIdPatch(
      new Request(`http://localhost:3000/api/members/${createdBody.member.id}`, {
        method: "PATCH",
        headers: ownerHeaders,
        body: JSON.stringify({ name: "Frank Manager", role: "manager" }),
      }),
      memberParams(createdBody.member.id),
    );
    expect(patchRes.status).toBe(200);
    const patchedBody = (await patchRes.json()) as { member: MemberSummary };
    expect(patchedBody.member.name).toBe("Frank Manager");
    expect(patchedBody.member.role).toBe("manager");

    // Demote last active Owner -> 400
    const demoteLastRes = await memberByIdPatch(
      new Request(`http://localhost:3000/api/members/${alice.id}`, {
        method: "PATCH",
        headers: ownerHeaders,
        body: JSON.stringify({ role: "manager" }),
      }),
      memberParams(alice.id),
    );
    expect(demoteLastRes.status).toBe(400);

    // Self-delete -> 400
    const selfDeleteRes = await memberByIdDelete(
      new Request(`http://localhost:3000/api/members/${alice.id}`, {
        method: "DELETE",
        headers: { authorization: `Bearer ${alice.apiKey}` },
      }),
      memberParams(alice.id),
    );
    expect(selfDeleteRes.status).toBe(400);

    // Reset password
    const resetRes = await memberResetPasswordPost(
      new Request(
        `http://localhost:3000/api/members/${createdBody.member.id}/reset-password`,
        {
          method: "POST",
          headers: ownerHeaders,
          body: JSON.stringify({ newPassword: "resetpassword99" }),
        },
      ),
      memberParams(createdBody.member.id),
    );
    expect(resetRes.status).toBe(200);

    const loginWithReset = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          username: "frank",
          password: "resetpassword99",
        }),
      }),
    );
    expect(loginWithReset.status).toBe(200);
    const frankCookie = extractCookieValue(
      loginWithReset.headers.get("set-cookie"),
      "tasks_session",
    )!;

    // Rotate Member API key
    const rotateRes = await memberRotateApiKeyPost(
      new Request(
        `http://localhost:3000/api/members/${createdBody.member.id}/rotate-api-key`,
        {
          method: "POST",
          headers: { authorization: `Bearer ${alice.apiKey}` },
        },
      ),
      memberParams(createdBody.member.id),
    );
    expect(rotateRes.status).toBe(200);
    const rotatedBody = (await rotateRes.json()) as {
      member: MemberSummary;
      apiKey: string;
    };
    expect(rotatedBody.apiKey.startsWith("tmcp_")).toBe(true);

    // Soft-delete Frank -> immediately invalidates his session and API key
    const deleteRes = await memberByIdDelete(
      new Request(`http://localhost:3000/api/members/${createdBody.member.id}`, {
        method: "DELETE",
        headers: { authorization: `Bearer ${alice.apiKey}` },
      }),
      memberParams(createdBody.member.id),
    );
    expect(deleteRes.status).toBe(200);

    const frankSessionCheck = await membersGet(
      new Request("http://localhost:3000/api/members", {
        headers: { cookie: `tasks_session=${frankCookie}` },
      }),
    );
    expect(frankSessionCheck.status).toBe(401);

    const frankKeyCheck = await membersGet(
      new Request("http://localhost:3000/api/members", {
        headers: { authorization: `Bearer ${rotatedBody.apiKey}` },
      }),
    );
    expect(frankKeyCheck.status).toBe(401);

    // Unused dave check: dave is still active
    const daveCheck = await membersGet(
      new Request("http://localhost:3000/api/members", {
        headers: { authorization: `Bearer ${dave.apiKey}` },
      }),
    );
    expect(daveCheck.status).toBe(200);
  });

  it("supports self-service password change, viewing own API key, and rotating own API key", async () => {
    const seeded = seedDatabase(ctx);
    const dave = seeded.members.find((m) => m.username === "dave")!;

    // Login as Dave via session cookie
    const loginRes = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          username: "dave",
          password: DEFAULT_SEED_PASSWORD,
        }),
      }),
    );
    expect(loginRes.status).toBe(200);
    const sessionCookie = extractCookieValue(
      loginRes.headers.get("set-cookie"),
      "tasks_session",
    )!;

    // Wrong current password -> 400
    const badChangeRes = await changePasswordPost(
      new Request("http://localhost:3000/api/auth/change-password", {
        method: "POST",
        headers: {
          cookie: `tasks_session=${sessionCookie}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          currentPassword: "wrongpassword",
          newPassword: "newdavepassword1",
        }),
      }),
    );
    expect(badChangeRes.status).toBe(400);

    // Valid password change -> 200
    const okChangeRes = await changePasswordPost(
      new Request("http://localhost:3000/api/auth/change-password", {
        method: "POST",
        headers: {
          cookie: `tasks_session=${sessionCookie}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          currentPassword: DEFAULT_SEED_PASSWORD,
          newPassword: "newdavepassword1",
        }),
      }),
    );
    expect(okChangeRes.status).toBe(200);

    // View own API key
    const getKeyRes = await ownApiKeyGet(
      new Request("http://localhost:3000/api/auth/api-key", {
        headers: { cookie: `tasks_session=${sessionCookie}` },
      }),
    );
    expect(getKeyRes.status).toBe(200);
    const keyBody = (await getKeyRes.json()) as { apiKey: string };
    expect(keyBody.apiKey).toBe(dave.apiKey);

    // Rotate own API key
    const rotateRes = await rotateOwnApiKeyPost(
      new Request("http://localhost:3000/api/auth/rotate-api-key", {
        method: "POST",
        headers: { cookie: `tasks_session=${sessionCookie}` },
      }),
    );
    expect(rotateRes.status).toBe(200);
    const rotatedBody = (await rotateRes.json()) as { apiKey: string };
    expect(rotatedBody.apiKey).not.toBe(dave.apiKey);
    expect(rotatedBody.apiKey.startsWith("tmcp_")).toBe(true);

    // Old key fails, new key works
    const oldKeyRes = await membersGet(
      new Request("http://localhost:3000/api/members", {
        headers: { authorization: `Bearer ${dave.apiKey}` },
      }),
    );
    expect(oldKeyRes.status).toBe(401);

    const newKeyRes = await membersGet(
      new Request("http://localhost:3000/api/members", {
        headers: { authorization: `Bearer ${rotatedBody.apiKey}` },
      }),
    );
    expect(newKeyRes.status).toBe(200);
  });
});
