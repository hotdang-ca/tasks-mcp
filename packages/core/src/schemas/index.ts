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

export const TaskBucketSchema = z.enum(["all", "today", "overdue"]);
export type TaskBucket = z.infer<typeof TaskBucketSchema>;

export const ListTasksFilterSchema = z.object({
  bucket: TaskBucketSchema.optional(),
  status: TaskStatusSchema.optional(),
  memberId: z.string().trim().min(1).optional(),
});
export type ListTasksFilter = z.infer<typeof ListTasksFilterSchema>;

const OptionalDescriptionSchema = z
  .string()
  .trim()
  .max(4000, "Description must be 4000 characters or fewer")
  .transform((value) => (value === "" ? null : value))
  .nullable()
  .optional();

export const CreateTaskInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title is required")
    .max(200, "Title must be 200 characters or fewer"),
  description: OptionalDescriptionSchema,
  assignedId: z.string().trim().min(1, "Assignee is required"),
  status: TaskStatusSchema.optional(),
  priority: TaskPrioritySchema.optional(),
  dueDate: CalendarDateSchema.nullable().optional(),
});
export type CreateTaskServiceInput = z.input<typeof CreateTaskInputSchema>;

export const UpdateTaskInputSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Title is required")
      .max(200, "Title must be 200 characters or fewer")
      .optional(),
    description: OptionalDescriptionSchema,
    assignedId: z.string().trim().min(1, "Assignee is required").optional(),
    status: TaskStatusSchema.optional(),
    priority: TaskPrioritySchema.optional(),
    dueDate: CalendarDateSchema.nullable().optional(),
  })
  .refine(
    (value) => Object.values(value).some((field) => field !== undefined),
    "At least one field must be provided to update a Task",
  );
export type UpdateTaskServiceInput = z.input<typeof UpdateTaskInputSchema>;

export const ShareTaskInputSchema = z.object({
  sharedWithId: z.string().trim().min(1, "Recipient Member is required"),
});
export type ShareTaskServiceInput = z.input<typeof ShareTaskInputSchema>;

function passwordSchema(label: string) {
  return z
    .string()
    .min(8, `${label} must be at least 8 characters`)
    .max(200, `${label} must be 200 characters or fewer`);
}

export const CreateMemberInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(120, "Name must be 120 characters or fewer"),
  username: z
    .string()
    .trim()
    .min(2, "Username must be at least 2 characters")
    .max(64, "Username must be 64 characters or fewer")
    .regex(
      /^[a-zA-Z0-9._-]+$/,
      "Username may only contain letters, numbers, dots, underscores, and hyphens",
    ),
  password: passwordSchema("Password"),
  role: RoleSchema,
});
export type CreateMemberServiceInput = z.input<typeof CreateMemberInputSchema>;

export const UpdateMemberInputSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Name is required")
      .max(120, "Name must be 120 characters or fewer")
      .optional(),
    role: RoleSchema.optional(),
  })
  .refine(
    (value) => Object.values(value).some((field) => field !== undefined),
    "At least one field must be provided to update a Member",
  );
export type UpdateMemberServiceInput = z.input<typeof UpdateMemberInputSchema>;

export const ResetMemberPasswordInputSchema = z.object({
  newPassword: passwordSchema("New password"),
});
export type ResetMemberPasswordServiceInput = z.input<
  typeof ResetMemberPasswordInputSchema
>;

export interface RotateMemberApiKeyResult {
  member: MemberSummary;
  apiKey: string;
}

export const ChangeOwnPasswordInputSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: passwordSchema("New password"),
});
export type ChangeOwnPasswordServiceInput = z.input<
  typeof ChangeOwnPasswordInputSchema
>;

export interface TaskShareView {
  id: string;
  taskId: string;
  sharedWith: TaskMemberRef;
  sharedBy: TaskMemberRef;
  createdAt: string;
}

export interface ShareTaskResult {
  share: TaskShareView;
  created: boolean;
}

export interface TaskMemberRef {
  id: string;
  name: string;
  username: string;
  role: Role;
}

export interface TaskPermissions {
  canEdit: boolean;
  canReassign: boolean;
  canSoftDelete: boolean;
}

export interface TaskView {
  id: string;
  companyId: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  isOverdue: boolean;
  isDueToday: boolean;
  isSharedWithMe: boolean;
  assignee: TaskMemberRef;
  creator: TaskMemberRef;
  createdAt: string;
  permissions: TaskPermissions;
}

export interface ListTasksResult {
  today: string;
  tasks: TaskView[];
}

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
