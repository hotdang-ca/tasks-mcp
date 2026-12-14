import { NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getCoreContext } from "@/lib/core";
import { serviceErrorToResponse } from "@/lib/http";

export async function POST(request: Request): Promise<Response> {
  const ctx = getCoreContext();
  const member = authenticateRequest(request, ctx);
  if (!member) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const apiKey = ctx.auth.rotateOwnApiKey(member);
    return NextResponse.json({ apiKey }, { status: 200 });
  } catch (error) {
    return serviceErrorToResponse(error);
  }
}
