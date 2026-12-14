import { NextResponse } from "next/server";
import { isServiceError } from "@tasks-mcp/core";

export function serviceErrorToResponse(error: unknown): Response {
  if (isServiceError(error)) {
    const status =
      error.code === "VALIDATION_ERROR"
        ? 400
        : error.code === "FORBIDDEN"
          ? 403
          : 404;
    return NextResponse.json({ error: error.message }, { status });
  }
  throw error;
}

export async function readJsonBody(request: Request): Promise<unknown | null> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
