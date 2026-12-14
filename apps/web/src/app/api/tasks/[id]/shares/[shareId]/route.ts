import { NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getCoreContext } from "@/lib/core";
import { serviceErrorToResponse } from "@/lib/http";

interface RouteContext {
  params: Promise<{ id: string; shareId: string }>;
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

  const { id, shareId } = await context.params;
  try {
    ctx.tasks.revokeTaskShare(member, id, shareId);
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    return serviceErrorToResponse(error);
  }
}
