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
      create(input): MemberRecord {
        const record: MemberRecord = {
          ...input,
          deletedAt: null,
        };
        db.insert(users).values(record).run();
        return record;
      },
      softDelete(id: string, deletedAt: string): void {
        db.update(users)
          .set({ deletedAt })
          .where(and(eq(users.id, id), isNull(users.deletedAt)))
          .run();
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
      softDeleteAll(deletedAt: string): void {
        db.update(sessions)
          .set({ deletedAt })
          .where(isNull(sessions.deletedAt))
          .run();
      },
    },

    tasks: {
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
      create(input): TaskShareRecord {
        const record: TaskShareRecord = {
          ...input,
          deletedAt: null,
        };
        db.insert(taskShares).values(record).run();
        return record;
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
