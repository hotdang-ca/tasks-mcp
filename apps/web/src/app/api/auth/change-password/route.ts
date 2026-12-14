import { NextResponse } from "next/server";
import type { ChangeOwnPasswordServiceInput } from "@tasks-mcp/core";
import { authenticateRequest } from "@/lib/auth";
import { getCoreContext } from "@/lib/core";
import { readJsonBody, serviceErrorToResponse } from "@/lib/http";

export async function POST(request: Request): Promise<Response> {
  const ctx = getCoreContext();
  const member = authenticateRequest(request, ctx);
  if (!member) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await readJsonBody(request);
  if (body === null) {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  try {
    ctx.auth.changeOwnPassword(member, body as ChangeOwnPasswordServiceInput);
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    return serviceErrorToResponse(error);
  }
}
