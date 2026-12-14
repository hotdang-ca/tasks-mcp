import { and, eq, gt, isNull } from "drizzle-orm";
import type { DrizzleDatabase } from "../db/client.js";
import {
  companies,
  sessions,
  tasks,
  taskShares,
  users,
} from "../db/schema.js";
import type {
  Company,
  MemberRecord,
  SessionRecord,
  TaskRecord,
  TaskShareRecord,
} from "../schemas/index.js";
import type { Repositories } from "./types.js";

export function createSqliteRepositories(db: DrizzleDatabase): Repositories {
  return {
    companies: {
      findById(id: string): Company | null {
        const row = db
          .select()
          .from(companies)
          .where(and(eq(companies.id, id), isNull(companies.deletedAt)))
          .get();
        return row ?? null;
      },
      findFirstActive(): Company | null {
        const row = db
          .select()
          .from(companies)
          .where(isNull(companies.deletedAt))
          .get();
        return row ?? null;
      },
      create(input): Company {
        const record: Company = {
          ...input,
          deletedAt: null,
        };
        db.insert(companies).values(record).run();
        return record;
      },
      softDeleteAll(deletedAt: string): void {
        db.update(companies)
          .set({ deletedAt })
          .where(isNull(companies.deletedAt))
          .run();
      },
    },

    members: {
      findById(id: string): MemberRecord | null {
        const row = db
          .select()
          .from(users)
          .where(and(eq(users.id, id), isNull(users.deletedAt)))
          .get();
        return row ?? null;
      },
      findByIdInCompany(id: string, companyId: string): MemberRecord | null {
        const row = db
          .select()
          .from(users)
          .where(
            and(
              eq(users.id, id),
              eq(users.companyId, companyId),
              isNull(users.deletedAt),
            ),
          )
          .get();
        return row ?? null;
      },
      findByIdInCompanyIncludingDeleted(
        id: string,
        companyId: string,
      ): MemberRecord | null {
        const row = db
          .select()
          .from(users)
          .where(and(eq(users.id, id), eq(users.companyId, companyId)))
          .get();
        return row ?? null;
      },
      findByUsername(username: string): MemberRecord | null {
        const row = db
          .select()
          .from(users)
          .where(and(eq(users.username, username), isNull(users.deletedAt)))
          .get();
        return row ?? null;
      },
      findByApiKey(apiKey: string): MemberRecord | null {
        const row = db
          .select()
          .from(users)
          .where(and(eq(users.apiKey, apiKey), isNull(users.deletedAt)))
          .get();
        return row ?? null;
      },
      listByCompany(companyId: string): MemberRecord[] {
        return db
          .select()
          .from(users)
          .where(and(eq(users.companyId, companyId), isNull(users.deletedAt)))
          .all();
      },
      listByCompanyIncludingDeleted(companyId: string): MemberRecord[] {
        return db
          .select()
          .from(users)
          .where(eq(users.companyId, companyId))
          .all();
      },
      create(input): MemberRecord {
        const record: MemberRecord = {
          ...input,
          deletedAt: null,
        };
        db.insert(users).values(record).run();
        return record;
      },
      update(id: string, companyId: string, patch): MemberRecord | null {
        const updated = db
          .update(users)
          .set(patch)
          .where(
            and(
              eq(users.id, id),
              eq(users.companyId, companyId),
              isNull(users.deletedAt),
            ),
          )
          .returning()
          .get();
        return updated ?? null;
      },
      softDelete(id: string, deletedAt: string): void {
        db.update(users)
          .set({ deletedAt })
          .where(and(eq(users.id, id), isNull(users.deletedAt)))
          .run();
      },
      softDeleteInCompany(
        id: string,
        companyId: string,
        deletedAt: string,
      ): boolean {
        const result = db
          .update(users)
          .set({ deletedAt })
          .where(
            and(
              eq(users.id, id),
              eq(users.companyId, companyId),
              isNull(users.deletedAt),
            ),
          )
          .run();
        return result.changes > 0;
      },
      softDeleteAll(deletedAt: string): void {
        db.update(users)
          .set({ deletedAt })
          .where(isNull(users.deletedAt))
          .run();
      },
    },

    sessions: {
      findActiveByTokenHash(tokenHash: string, nowIso: string): SessionRecord | null {
        const row = db
          .select()
          .from(sessions)
          .where(
            and(
              eq(sessions.tokenHash, tokenHash),
              isNull(sessions.deletedAt),
              gt(sessions.expiresAt, nowIso),
            ),
          )
          .get();
        if (!row) return null;
        return {
          id: row.id,
          memberId: row.userId,
          tokenHash: row.tokenHash,
          expiresAt: row.expiresAt,
          createdAt: row.createdAt,
          deletedAt: row.deletedAt,
        };
      },
      create(input): SessionRecord {
        db.insert(sessions)
          .values({
            id: input.id,
            userId: input.memberId,
            tokenHash: input.tokenHash,
            expiresAt: input.expiresAt,
            createdAt: input.createdAt,
            deletedAt: null,
          })
          .run();
        return {
          ...input,
          deletedAt: null,
        };
      },
      softDeleteByTokenHash(tokenHash: string, deletedAt: string): void {
        db.update(sessions)
          .set({ deletedAt })
          .where(and(eq(sessions.tokenHash, tokenHash), isNull(sessions.deletedAt)))
          .run();
      },
      softDeleteByMemberId(memberId: string, deletedAt: string): void {
        db.update(sessions)
          .set({ deletedAt })
          .where(and(eq(sessions.userId, memberId), isNull(sessions.deletedAt)))
          .run();
      },
      softDeleteAll(deletedAt: string): void {
        db.update(sessions)
          .set({ deletedAt })
          .where(isNull(sessions.deletedAt))
          .run();
      },
    },

    tasks: {
      findById(id: string, companyId: string): TaskRecord | null {
        const row = db
          .select()
          .from(tasks)
          .where(
            and(
              eq(tasks.id, id),
              eq(tasks.companyId, companyId),
              isNull(tasks.deletedAt),
            ),
          )
          .get();
        return row ?? null;
      },
      listByCompany(companyId: string): TaskRecord[] {
        return db
          .select()
          .from(tasks)
          .where(and(eq(tasks.companyId, companyId), isNull(tasks.deletedAt)))
          .all();
      },
      create(input): TaskRecord {
        const record: TaskRecord = {
          ...input,
          deletedAt: null,
        };
        db.insert(tasks).values(record).run();
        return record;
      },
      update(id: string, companyId: string, patch): TaskRecord | null {
        const updated = db
          .update(tasks)
          .set(patch)
          .where(
            and(
              eq(tasks.id, id),
              eq(tasks.companyId, companyId),
              isNull(tasks.deletedAt),
            ),
          )
          .returning()
          .get();
        return updated ?? null;
      },
      softDelete(id: string, companyId: string, deletedAt: string): boolean {
        const result = db
          .update(tasks)
          .set({ deletedAt })
          .where(
            and(
              eq(tasks.id, id),
              eq(tasks.companyId, companyId),
              isNull(tasks.deletedAt),
            ),
          )
          .run();
        return result.changes > 0;
      },
      softDeleteAll(deletedAt: string): void {
        db.update(tasks)
          .set({ deletedAt })
          .where(isNull(tasks.deletedAt))
          .run();
      },
    },

    taskShares: {
      listByTask(taskId: string): TaskShareRecord[] {
        return db
          .select()
          .from(taskShares)
          .where(and(eq(taskShares.taskId, taskId), isNull(taskShares.deletedAt)))
          .all();
      },
      listActiveByMember(memberId: string): TaskShareRecord[] {
        return db
          .select()
          .from(taskShares)
          .where(
            and(
              eq(taskShares.sharedWithId, memberId),
              isNull(taskShares.deletedAt),
            ),
          )
          .all();
      },
      findActiveByTaskAndMember(
        taskId: string,
        memberId: string,
      ): TaskShareRecord | null {
        const row = db
          .select()
          .from(taskShares)
          .where(
            and(
              eq(taskShares.taskId, taskId),
              eq(taskShares.sharedWithId, memberId),
              isNull(taskShares.deletedAt),
            ),
          )
          .get();
        return row ?? null;
      },
      hasActiveShare(taskId: string, memberId: string): boolean {
        const row = db
          .select({ id: taskShares.id })
          .from(taskShares)
          .where(
            and(
              eq(taskShares.taskId, taskId),
              eq(taskShares.sharedWithId, memberId),
              isNull(taskShares.deletedAt),
            ),
          )
          .get();
        return row !== undefined;
      },
      create(input): TaskShareRecord {
        const record: TaskShareRecord = {
          ...input,
          deletedAt: null,
        };
        db.insert(taskShares).values(record).run();
        return record;
      },
      softDelete(id: string, taskId: string, deletedAt: string): boolean {
        const result = db
          .update(taskShares)
          .set({ deletedAt })
          .where(
            and(
              eq(taskShares.id, id),
              eq(taskShares.taskId, taskId),
              isNull(taskShares.deletedAt),
            ),
          )
          .run();
        return result.changes > 0;
      },
      softDeleteAll(deletedAt: string): void {
        db.update(taskShares)
          .set({ deletedAt })
          .where(isNull(taskShares.deletedAt))
          .run();
      },
    },
  };
}
