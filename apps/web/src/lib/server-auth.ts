import { cookies } from "next/headers";
import type { AuthenticatedMember } from "@tasks-mcp/core";
import { SESSION_COOKIE_NAME } from "./auth";
import { getCoreContext } from "./core";

export async function getSessionMember(): Promise<AuthenticatedMember | null> {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionToken) {
    return null;
  }
  return getCoreContext().auth.authenticateSessionToken(sessionToken);
}
