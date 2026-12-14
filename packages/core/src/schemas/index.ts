import { z } from "zod";

export const RoleSchema = z.enum(["owner", "manager", "user"]);
export type Role = z.infer<typeof RoleSchema>;

export const TaskStatusSchema = z.enum(["pending", "in_progress", "completed"]);
export type TaskStatus = z.infer<typeof TaskStatusSchema>;

export const TaskPrioritySchema = z.enum(["low", "medium", "high"]);
export type TaskPriority = z.infer<typeof TaskPrioritySchema>;

export const CalendarDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format")
  .refine((val) => {
    const [y, m, d] = val.split("-").map(Number);
    if (!y || !m || !d) return false;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return (
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === m - 1 &&
      dt.getUTCDate() === d
    );
  }, "Invalid calendar date");

export const LoginInputSchema = z.object({
  username: z.string().trim().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
});
export type LoginInput = z.infer<typeof LoginInputSchema>;

export interface Company {
  id: string;
  name: string;
  createdAt: string;
  createdBy: string | null;
  deletedAt: string | null;
}

export interface MemberRecord {
  id: string;
  companyId: string;
  name: string;
  username: string;
  passwordHash: string;
  role: Role;
  apiKey: string;
  createdAt: string;
  createdBy: string | null;
  deletedAt: string | null;
}

export interface MemberSummary {
  id: string;
  companyId: string;
  name: string;
  username: string;
  role: Role;
  createdAt: string;
}

export interface AuthenticatedMember extends MemberSummary {
  companyName: string;
}

export interface SessionRecord {
  id: string;
  memberId: string;
  tokenHash: string;
  expiresAt: string;
  createdAt: string;
  deletedAt: string | null;
}

export interface TaskRecord {
  id: string;
  companyId: string;
  title: string;
  description: string | null;
  assignedId: string;
  createdById: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  createdAt: string;
  createdBy: string;
  deletedAt: string | null;
}

export interface TaskShareRecord {
  id: string;
  taskId: string;
  sharedWithId: string;
  sharedById: string;
  createdAt: string;
  deletedAt: string | null;
}
