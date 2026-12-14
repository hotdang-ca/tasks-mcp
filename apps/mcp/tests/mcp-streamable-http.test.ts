import { afterEach, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import {
  createCoreContext,
  seedDatabase,
  type CoreContext,
} from "@tasks-mcp/core";
import { startMcpHttpServer, type RunningMcpHttpServer } from "../src/http-server.js";

const FIXED_NOW = new Date("2026-05-12T14:00:00.000Z");
const FIXED_TIMEZONE = "UTC";

const contexts: CoreContext[] = [];
const servers: RunningMcpHttpServer[] = [];

afterEach(async () => {
  while (servers.length > 0) {
    await servers.pop()?.close();
  }
  while (contexts.length > 0) {
    contexts.pop()?.close();
  }
});

async function setupHttpServer() {
  const ctx = createCoreContext(":memory:", {
    clock: () => FIXED_NOW,
    timeZone: FIXED_TIMEZONE,
  });
  contexts.push(ctx);
  const seeded = seedDatabase(ctx);
  const running = await startMcpHttpServer(ctx, { port: 0, host: "127.0.0.1" });
  servers.push(running);
  return { ctx, seeded, running };
}

describe("MCP Streamable HTTP Seam", () => {
  it("rejects missing, malformed, and invalid Bearer API keys with HTTP 401", async () => {
    const { running } = await setupHttpServer();

    const missingAuth = await fetch(running.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }),
    });
    expect(missingAuth.status).toBe(401);

    const malformedAuth = await fetch(running.url, {
      method: "POST",
      headers: {
        authorization: "Basic dXNlcjpwYXNz",
        "content-type": "application/json",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "initialize", params: {} }),
    });
    expect(malformedAuth.status).toBe(401);

    const invalidKey = await fetch(running.url, {
      method: "POST",
      headers: {
        authorization: "Bearer tmcp_not_a_real_key",
        "content-type": "application/json",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 3, method: "initialize", params: {} }),
    });
    expect(invalidKey.status).toBe(401);
  });

  it("allows an authenticated MCP client to list/read resources, call tools, and get prompts scoped to the authenticated Member", async () => {
    const { seeded, running } = await setupHttpServer();
    const dave = seeded.members.find((m) => m.username === "dave")!;
    const alice = seeded.members.find((m) => m.username === "alice")!;

    // Connect as User Dave over Streamable HTTP
    const daveClient = new Client({ name: "http-smoke-dave", version: "1.0.0" });
    const daveTransport = new StreamableHTTPClientTransport(new URL(running.url), {
      requestInit: {
        headers: {
          Authorization: `Bearer ${dave.apiKey}`,
        },
      },
    });
    await daveClient.connect(daveTransport);

    try {
      const resources = await daveClient.listResources();
      expect(resources.resources.map((r) => r.uri)).toEqual(
        expect.arrayContaining(["todo://company/today", "todo://company/members"]),
      );

      // Read todo://company/today as Dave: sees Dave's tasks + Bob's shared task, not Alice's
      const todayRes = await daveClient.readResource({ uri: "todo://company/today" });
      const todayData = JSON.parse(
        (todayRes.contents[0] as { text: string }).text,
      ) as {
        date: string;
        members: Array<{ name: string; today: Array<{ title: string }> }>;
      };
      expect(todayData.date).toBe("2026-05-12");
      const memberNames = todayData.members.map((m) => m.name);
      expect(memberNames).toContain("Dave User");
      expect(memberNames).toContain("Bob Manager"); // shared task
      expect(memberNames).not.toContain("Alice Owner");

      // Call add_task as Dave for himself -> succeeds
      const createdRes = await daveClient.callTool({
        name: "add_task",
        arguments: {
          title: "HTTP smoke test task",
          assignee_name: "Dave User",
          priority: "high",
        },
      });
      expect(createdRes.isError).not.toBe(true);
      const createdPayload = JSON.parse(
        (createdRes.content as Array<{ text: string }>)[0]!.text,
      ) as { task: { id: string; title: string } };
      expect(createdPayload.task.title).toBe("HTTP smoke test task");

      // Call add_task as Dave for Bob -> rejected by Role ceiling
      const forbiddenRes = await daveClient.callTool({
        name: "add_task",
        arguments: {
          title: "Not allowed for Dave",
          assignee_name: "Bob Manager",
        },
      });
      expect(forbiddenRes.isError).toBe(true);

      // Call complete_task on Dave's newly created task -> succeeds
      const completedRes = await daveClient.callTool({
        name: "complete_task",
        arguments: { task_id: createdPayload.task.id },
      });
      expect(completedRes.isError).not.toBe(true);

      // Invoke morning_briefing prompt
      const promptRes = await daveClient.getPrompt({ name: "morning_briefing" });
      expect(promptRes.messages.length).toBeGreaterThan(0);
    } finally {
      await daveClient.close();
    }

    // Connect as Owner Alice to confirm separate per-request Member binding
    const aliceClient = new Client({ name: "http-smoke-alice", version: "1.0.0" });
    const aliceTransport = new StreamableHTTPClientTransport(new URL(running.url), {
      requestInit: {
        headers: {
          Authorization: `Bearer ${alice.apiKey}`,
        },
      },
    });
    await aliceClient.connect(aliceTransport);

    try {
      const todayRes = await aliceClient.readResource({ uri: "todo://company/today" });
      const todayData = JSON.parse(
        (todayRes.contents[0] as { text: string }).text,
      ) as {
        members: Array<{ name: string }>;
      };
      expect(todayData.members.map((m) => m.name)).toContain("Alice Owner");
    } finally {
      await aliceClient.close();
    }
  });

  it("rejects rotated API keys and soft-deleted Members with HTTP 401 and returns 404 for unknown paths", async () => {
    const { ctx, seeded, running } = await setupHttpServer();
    const alice = seeded.members.find((m) => m.username === "alice")!;
    const eve = seeded.members.find((m) => m.username === "eve")!;
    const aliceActor = ctx.auth.authenticateApiKey(alice.apiKey)!;

    // Rotate Eve's API key -> old key immediately gets 401
    const oldEveKey = eve.apiKey;
    const rotated = ctx.members.rotateMemberApiKey(aliceActor, eve.id);

    const oldKeyRes = await fetch(running.url, {
      method: "POST",
      headers: {
        authorization: `Bearer ${oldEveKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }),
    });
    expect(oldKeyRes.status).toBe(401);

    // Soft-delete Eve -> new key immediately gets 401
    ctx.members.softDeleteMember(aliceActor, eve.id);

    const deletedMemberRes = await fetch(running.url, {
      method: "POST",
      headers: {
        authorization: `Bearer ${rotated.apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "initialize", params: {} }),
    });
    expect(deletedMemberRes.status).toBe(401);

    // Non-/mcp path returns 404
    const notFoundRes = await fetch(`http://${running.host}:${running.port}/other`, {
      method: "GET",
    });
    expect(notFoundRes.status).toBe(404);
  });
});
