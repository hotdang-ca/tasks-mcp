import { NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getCoreContext } from "@/lib/core";
import { serviceErrorToResponse } from "@/lib/http";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(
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
    const result = ctx.members.rotateMemberApiKey(member, id);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return serviceErrorToResponse(error);
  }
}
