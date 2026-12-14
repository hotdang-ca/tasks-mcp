import { NextResponse } from "next/server";
import {
  CreateTaskInputSchema,
  ListTasksFilterSchema,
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
  const rawFilter = {
    bucket: url.searchParams.get("bucket") ?? undefined,
    status: url.searchParams.get("status") ?? undefined,
    memberId: url.searchParams.get("memberId") ?? undefined,
  };

  const parsedFilter = ListTasksFilterSchema.safeParse(rawFilter);
  if (!parsedFilter.success) {
    const message = parsedFilter.error.issues
      .map((issue) => issue.message)
      .join("; ");
    return NextResponse.json({ error: message }, { status: 400 });
  }

  try {
    const result = ctx.tasks.listTasks(member, parsedFilter.data);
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

  const parsed = CreateTaskInputSchema.safeParse(body);
  if (!parsed.success) {
    const message = parsed.error.issues
      .map((issue) => issue.message)
      .join("; ");
    return NextResponse.json({ error: message }, { status: 400 });
  }

  try {
    const task = ctx.tasks.createTask(member, parsed.data);
    return NextResponse.json({ task }, { status: 201 });
  } catch (error) {
    return serviceErrorToResponse(error);
  }
}
