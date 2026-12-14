# Coding Standards

Review-time judgement calls not enforced by TypeScript or `npm run check`. Read alongside `GLOSSARY.md` and `docs/adr/`.

## API Authentication

- Every route handler under `apps/web/src/app/api/` except `/api/auth/login` calls `authenticateRequest(request, ctx)` first and returns `401` when unauthenticated or soft-deleted.
- Server Components read the current session via `getSessionMember()` in `apps/web/src/lib/server-auth.ts`.

## Persistence & Domain Vocabulary

- Domain, service, and repository types use `GLOSSARY.md` terms (for example `memberId`, `MemberRecord`, `TaskShareRecord`). Map database column names (such as `users` / `user_id`) exclusively inside the SQLite repository adapter.
- Keep `packages/core/src/db/schema.ts` and `DDL_STATEMENTS` in `packages/core/src/db/client.ts` in lockstep whenever tables, columns, or indexes change.
- Every query filters `deleted_at IS NULL` and scopes by `company_id`.
