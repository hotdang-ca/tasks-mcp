import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createCoreContext,
  seedDatabase,
  DEFAULT_SEED_PASSWORD,
  type CoreContext,
} from "@tasks-mcp/core";
import { setCoreContextForTests } from "@/lib/core";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as meGet } from "@/app/api/auth/me/route";

function extractCookieValue(setCookieHeader: string | null, name: string): string | null {
  if (!setCookieHeader) return null;
  const match = setCookieHeader.match(new RegExp(`${name}=([^;]+)`));
  return match?.[1] ?? null;
}

describe("Web HTTP API Seam: /api/auth/*", () => {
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

  it("logs in with username/password, sets HTTP-only SameSite=Lax cookie, serves /api/auth/me, and invalidates on logout", async () => {
    seedDatabase(ctx);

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

    expect(loginRes.status).toBe(200);
    const setCookie = loginRes.headers.get("set-cookie");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");
    const sessionToken = extractCookieValue(setCookie, "tasks_session");
    expect(sessionToken).toBeTruthy();

    const loginBody = (await loginRes.json()) as {
      member: { username: string; role: string; companyName: string };
    };
    expect(loginBody.member.username).toBe("alice");
    expect(loginBody.member.role).toBe("owner");
    expect(loginBody.member.companyName).toBe("Acme Corp");

    // /api/auth/me accepts the session cookie
    const meRes = await meGet(
      new Request("http://localhost:3000/api/auth/me", {
        headers: { cookie: `tasks_session=${sessionToken}` },
      }),
    );
    expect(meRes.status).toBe(200);
    const meBody = (await meRes.json()) as { member: { username: string } };
    expect(meBody.member.username).toBe("alice");

    // Logout soft-deletes the session
    const logoutRes = await logoutPost(
      new Request("http://localhost:3000/api/auth/logout", {
        method: "POST",
        headers: { cookie: `tasks_session=${sessionToken}` },
      }),
    );
    expect(logoutRes.status).toBe(200);

    // Subsequent /api/auth/me and /api/auth/logout with the old cookie are rejected with 401
    const meAfterLogout = await meGet(
      new Request("http://localhost:3000/api/auth/me", {
        headers: { cookie: `tasks_session=${sessionToken}` },
      }),
    );
    expect(meAfterLogout.status).toBe(401);

    const logoutAgain = await logoutPost(
      new Request("http://localhost:3000/api/auth/logout", {
        method: "POST",
        headers: { cookie: `tasks_session=${sessionToken}` },
      }),
    );
    expect(logoutAgain.status).toBe(401);
  });

  it("returns 400 on malformed login input and 401 on wrong credentials", async () => {
    seedDatabase(ctx);

    const badReq = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: "", password: "" }),
      }),
    );
    expect(badReq.status).toBe(400);

    const wrongCreds = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: "alice", password: "wrong" }),
      }),
    );
    expect(wrongCreds.status).toBe(401);
  });

  it("authenticates /api/auth/me via Authorization: Bearer <api_key> and rejects soft-deleted Members with 401", async () => {
    const seeded = seedDatabase(ctx);
    const dave = seeded.members.find((m) => m.username === "dave")!;

    const okRes = await meGet(
      new Request("http://localhost:3000/api/auth/me", {
        headers: { authorization: `Bearer ${dave.apiKey}` },
      }),
    );
    expect(okRes.status).toBe(200);
    const body = (await okRes.json()) as { member: { username: string; role: string } };
    expect(body.member.username).toBe("dave");
    expect(body.member.role).toBe("user");

    // Soft-delete Dave
    ctx.repositories.members.softDelete(dave.id, "2026-12-14T15:05:00.000Z");

    const rejectedRes = await meGet(
      new Request("http://localhost:3000/api/auth/me", {
        headers: { authorization: `Bearer ${dave.apiKey}` },
      }),
    );
    expect(rejectedRes.status).toBe(401);
  });
});
