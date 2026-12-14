import { NextResponse } from "next/server";
import type { CreateMemberServiceInput } from "@tasks-mcp/core";
import { authenticateRequest } from "@/lib/auth";
import { getCoreContext } from "@/lib/core";
import { readJsonBody, serviceErrorToResponse } from "@/lib/http";

export async function GET(request: Request): Promise<Response> {
  const ctx = getCoreContext();
  const member = authenticateRequest(request, ctx);
  if (!member) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const members = ctx.members.listMembers(member);
    return NextResponse.json({ members }, { status: 200 });
  } catch (error) {
    return serviceErrorToResponse(error);
  }
}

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
    const created = ctx.members.createMember(
      member,
      body as CreateMemberServiceInput,
    );
    return NextResponse.json({ member: created }, { status: 201 });
  } catch (error) {
    return serviceErrorToResponse(error);
  }
}
