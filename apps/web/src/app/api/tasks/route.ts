import { NextResponse } from "next/server";
import type {
  CreateTaskServiceInput,
  ListTasksFilter,
} from "@tasks-mcp/core";
import { authenticateRequest } from "@/lib/auth";
import { getCoreContext } from "@/lib/core";
import { readJsonBody, serviceErrorToResponse } from "@/lib/http";

export async function GET(request: Request): Promise<Response> {
  const ctx = getCoreContext();
  const member = authenticateRequest(request, ctx);
  if (!member) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const filter = {
    bucket: url.searchParams.get("bucket") ?? undefined,
    status: url.searchParams.get("status") ?? undefined,
    memberId: url.searchParams.get("memberId") ?? undefined,
  } as ListTasksFilter;

  try {
    const result = ctx.tasks.listTasks(member, filter);
    return NextResponse.json(result, { status: 200 });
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
    const task = ctx.tasks.createTask(member, body as CreateTaskServiceInput);
    return NextResponse.json({ task }, { status: 201 });
  } catch (error) {
    return serviceErrorToResponse(error);
  }
}
