import { NextResponse } from "next/server";
import type { ShareTaskServiceInput } from "@tasks-mcp/core";
import { authenticateRequest } from "@/lib/auth";
import { getCoreContext } from "@/lib/core";
import { readJsonBody, serviceErrorToResponse } from "@/lib/http";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(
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
    const shares = ctx.tasks.listTaskShares(member, id);
    return NextResponse.json({ shares }, { status: 200 });
  } catch (error) {
    return serviceErrorToResponse(error);
  }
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

  const body = await readJsonBody(request);
  if (body === null) {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { id } = await context.params;
  try {
    const result = ctx.tasks.shareTask(
      member,
      id,
      body as ShareTaskServiceInput,
    );
    return NextResponse.json(result, { status: result.created ? 201 : 200 });
  } catch (error) {
    return serviceErrorToResponse(error);
  }
}
