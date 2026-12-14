import { NextResponse } from "next/server";
import { LoginInputSchema } from "@tasks-mcp/core";
import { buildSessionCookie } from "@/lib/auth";
import { getCoreContext } from "@/lib/core";

export async function POST(request: Request): Promise<Response> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body" },
      { status: 400 },
    );
  }

  const parsed = LoginInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validation failed",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const ctx = getCoreContext();
  const result = ctx.auth.loginWithPassword(parsed.data);
  if (!result) {
    return NextResponse.json(
      { error: "Invalid username or password" },
      { status: 401 },
    );
  }

  const response = NextResponse.json({ member: result.member }, { status: 200 });
  response.headers.set(
    "Set-Cookie",
    buildSessionCookie(result.sessionToken, result.expiresAt),
  );
  return response;
}
