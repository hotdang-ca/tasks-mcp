import { sqliteTable, text, uniqueIndex, index } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

export const companies = sqliteTable("companies", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: text("created_at").notNull(),
  createdBy: text("created_by"),
  deletedAt: text("deleted_at"),
});

export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    companyId: text("company_id")
      .notNull()
      .references(() => companies.id),
    name: text("name").notNull(),
    username: text("username").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: text("role", { enum: ["owner", "manager", "user"] }).notNull(),
    apiKey: text("api_key").notNull(),
    createdAt: text("created_at").notNull(),
    createdBy: text("created_by"),
    deletedAt: text("deleted_at"),
  },
  (table) => [
    uniqueIndex("users_active_username_idx")
      .on(table.username)
      .where(sql`${table.deletedAt} IS NULL`),
    uniqueIndex("users_api_key_idx").on(table.apiKey),
    index("users_company_idx").on(table.companyId),
  ],
);

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    tokenHash: text("token_hash").notNull(),
    expiresAt: text("expires_at").notNull(),
    createdAt: text("created_at").notNull(),
    deletedAt: text("deleted_at"),
  },
  (table) => [
    uniqueIndex("sessions_token_hash_idx").on(table.tokenHash),
    index("sessions_user_idx").on(table.userId),
  ],
);

export const tasks = sqliteTable(
  "tasks",
  {
    id: text("id").primaryKey(),
    companyId: text("company_id")
      .notNull()
      .references(() => companies.id),
    title: text("title").notNull(),
    description: text("description"),
    assignedId: text("assigned_id")
      .notNull()
      .references(() => users.id),
    createdById: text("created_by_id")
      .notNull()
      .references(() => users.id),
    status: text("status", {
      enum: ["pending", "in_progress", "completed"],
    }).notNull(),
    priority: text("priority", { enum: ["low", "medium", "high"] }).notNull(),
    dueDate: text("due_date"),
    createdAt: text("created_at").notNull(),
    createdBy: text("created_by").notNull(),
    deletedAt: text("deleted_at"),
  },
  (table) => [
    index("tasks_company_idx").on(table.companyId),
    index("tasks_assigned_idx").on(table.assignedId),
    index("tasks_due_date_idx").on(table.dueDate),
  ],
);

export const taskShares = sqliteTable(
  "task_shares",
  {
    id: text("id").primaryKey(),
    taskId: text("task_id")
      .notNull()
      .references(() => tasks.id),
    sharedWithId: text("shared_with_id")
      .notNull()
      .references(() => users.id),
    sharedById: text("shared_by_id")
      .notNull()
      .references(() => users.id),
    createdAt: text("created_at").notNull(),
    deletedAt: text("deleted_at"),
  },
  (table) => [
    uniqueIndex("task_shares_active_unique_idx")
      .on(table.taskId, table.sharedWithId)
      .where(sql`${table.deletedAt} IS NULL`),
    index("task_shares_shared_with_idx").on(table.sharedWithId),
  ],
);
