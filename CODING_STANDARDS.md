# Coding Standards

Review-time judgement calls not enforced by TypeScript or `npm run check`. Read alongside `GLOSSARY.md` and `docs/adr/`.

## API & Auth

- Let `packages/core` services own Zod input validation; API route handlers handle authentication, JSON body parsing, and `serviceErrorToResponse(error)`. (API `authenticateRequest` and page `getSessionMember` checks are enforced automatically by `npm run check`.)
- MCP tools use `.strict()` Zod object schemas (rejecting unknown keys), and MCP handlers re-validate the caller's API key on every request so soft-deleted Members and rotated keys are rejected immediately.

## Persistence & Domain Vocabulary

- Domain, service, and repository types use `GLOSSARY.md` terms (for example `memberId`, `MemberRecord`, `TaskShareRecord`). Map database column names (such as `users` / `user_id`) exclusively inside the SQLite repository adapter.
- Keep `packages/core/src/db/schema.ts` and `DDL_STATEMENTS` in `packages/core/src/db/client.ts` in lockstep whenever tables, columns, or indexes change.
- Every query filters `deleted_at IS NULL` and scopes by `company_id`. Unscoped `members.findById` is reserved for pre-auth identity resolution; post-auth services use company-scoped lookups. Historical lookups (`*IncludingDeleted`) may omit `deleted_at IS NULL` only for display or permission resolution on active records, and must still scope by `company_id`.
- List services return a deterministic order with a stable tie-breaker (such as `name` or `id`) so fixed-clock tests never depend on SQLite index scan order.
