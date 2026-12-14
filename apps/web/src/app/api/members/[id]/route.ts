import { NextResponse } from "next/server";
import type { UpdateMemberServiceInput } from "@tasks-mcp/core";
import { authenticateRequest } from "@/lib/auth";
import { getCoreContext } from "@/lib/core";
import { readJsonBody, serviceErrorToResponse } from "@/lib/http";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const ctx = getCoreContext();
  const member = authenticateRequest(request, ctx);
  if (!member) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await readJsonBody(request);
  if (body === null) {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { id } = await context.params;
  try {
    const updated = ctx.members.updateMember(
      member,
      id,
      body as UpdateMemberServiceInput,
    );
    return NextResponse.json({ member: updated }, { status: 200 });
  } catch (error) {
    return serviceErrorToResponse(error);
  }
}

export async function DELETE(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const ctx = getCoreContext();
  const member = authenticateRequest(request, ctx);
  if (!member) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    ctx.members.softDeleteMember(member, id);
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    return serviceErrorToResponse(error);
  }
}
