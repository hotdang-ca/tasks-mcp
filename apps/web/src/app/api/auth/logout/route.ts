import { NextResponse } from "next/server";
import {
  authenticateRequest,
  buildClearSessionCookie,
  parseCookieHeader,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { getCoreContext } from "@/lib/core";

export async function POST(request: Request): Promise<Response> {
  const ctx = getCoreContext();
  const member = authenticateRequest(request, ctx);
  if (!member) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sessionToken = parseCookieHeader(
    request.headers.get("cookie"),
    SESSION_COOKIE_NAME,
  );
  if (sessionToken) {
    ctx.auth.logoutSession(sessionToken);
  }

  const response = NextResponse.json({ ok: true }, { status: 200 });
  response.headers.set("Set-Cookie", buildClearSessionCookie());
  return response;
}
