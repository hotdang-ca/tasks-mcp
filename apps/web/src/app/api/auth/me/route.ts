import { NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getCoreContext } from "@/lib/core";

export async function GET(request: Request): Promise<Response> {
  const ctx = getCoreContext();
  const member = authenticateRequest(request, ctx);
  if (!member) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({ member }, { status: 200 });
}
