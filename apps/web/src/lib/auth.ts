import type { AuthenticatedMember, CoreContext } from "@tasks-mcp/core";

export const SESSION_COOKIE_NAME = "tasks_session";

export function parseCookieHeader(
  cookieHeader: string | null,
  name: string,
): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

export function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() ?? null;
}

export function authenticateRequest(
  request: Request,
  ctx: CoreContext,
): AuthenticatedMember | null {
  const bearer = extractBearerToken(request.headers.get("authorization"));
  if (bearer) {
    return ctx.auth.authenticateApiKey(bearer);
  }

  const sessionToken = parseCookieHeader(
    request.headers.get("cookie"),
    SESSION_COOKIE_NAME,
  );
  if (sessionToken) {
    return ctx.auth.authenticateSessionToken(sessionToken);
  }

  return null;
}

export function buildSessionCookie(token: string, expiresAtIso: string): string {
  const expires = new Date(expiresAtIso).toUTCString();
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Expires=${expires}${secure}`;
}

export function buildClearSessionCookie(): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}
