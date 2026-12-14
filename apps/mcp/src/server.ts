import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  CalendarDateSchema,
  canViewAllTasksForMember,
  ServiceError,
  TaskPrioritySchema,
  TaskStatusSchema,
  type AuthenticatedMember,
  type CoreContext,
  type MemberSummary,
  type Role,
  type TaskPriority,
  type TaskStatus,
  type TaskView,
} from "@tasks-mcp/core";
import { MCP_SERVER_NAME, MCP_SERVER_VERSION } from "./index.js";

export interface TodayTask {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  isSharedWithMe: boolean;
}

export interface TodayMemberBucket {
  id: string;
  name: string;
  role: Role;
  today: TodayTask[];
  overdue: TodayTask[];
}

export interface TodaySnapshot {
  date: string;
  timezone: string;
  members: TodayMemberBucket[];
}

export function requireMcpApiKey(apiKey: string | undefined): string {
  const trimmed = apiKey?.trim();
  if (!trimmed) {
    throw new Error(
      "Missing TASKS_API_KEY environment variable. Set TASKS_API_KEY to a valid active Member API key.",
    );
  }
  return trimmed;
}

export function authenticateMcpApiKey(
  ctx: CoreContext,
  apiKey: string | undefined,
): AuthenticatedMember {
  const trimmed = requireMcpApiKey(apiKey);
  const actor = ctx.auth.authenticateApiKey(trimmed);
  if (!actor) {
    throw new Error(
      "Authentication failed: TASKS_API_KEY is invalid, revoked, or belongs to an inactive Member.",
    );
  }
  return actor;
}

export function resolveTimeZone(timeZone?: string): string {
  const configured = timeZone ?? process.env.TASKS_TIMEZONE;
  if (configured && configured.trim().length > 0) {
    return configured.trim();
  }
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function toTodayTask(task: TaskView): TodayTask {
  return {
    id: task.id,
    title: task.title,
    description: task.description,
    status: task.status,
    priority: task.priority,
    dueDate: task.dueDate,
    isSharedWithMe: task.isSharedWithMe,
  };
}

export function buildTodaySnapshot(
  ctx: CoreContext,
  actor: AuthenticatedMember,
): TodaySnapshot {
  const { today, tasks } = ctx.tasks.listTasks(actor);
  const timezone = resolveTimeZone(ctx.timeZone);

  const buckets = new Map<string, TodayMemberBucket>();

  for (const task of tasks) {
    if (!task.isDueToday && !task.isOverdue) {
      continue;
    }
    let bucket = buckets.get(task.assignee.id);
    if (!bucket) {
      bucket = {
        id: task.assignee.id,
        name: task.assignee.name,
        role: task.assignee.role,
        today: [],
        overdue: [],
      };
      buckets.set(task.assignee.id, bucket);
    }
    const summary = toTodayTask(task);
    if (task.isDueToday) {
      bucket.today.push(summary);
    } else if (task.isOverdue) {
      bucket.overdue.push(summary);
    }
  }

  const members = [...buckets.values()].sort(
    (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
  );

  return {
    date: today,
    timezone,
    members,
  };
}

function jsonResourceResult(uri: URL, payload: unknown) {
  return {
    contents: [
      {
        uri: uri.href,
        mimeType: "application/json",
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

function toolJsonResult(payload: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

function toolErrorResult(message: string) {
  return {
    content: [
      {
        type: "text" as const,
        text: message,
      },
    ],
    isError: true as const,
  };
}

function resolveMemberByName(
  ctx: CoreContext,
  actor: AuthenticatedMember,
  name: string,
): { ok: true; member: MemberSummary } | { ok: false; message: string } {
  const activeMembers = ctx.members.listMembers(actor);
  const needle = name.trim().toLowerCase();
  const matches = activeMembers.filter(
    (m) => m.name.trim().toLowerCase() === needle,
  );

  if (matches.length === 1) {
    return { ok: true, member: matches[0]! };
  }

  const validNames = activeMembers.map((m) => m.name).join(", ");
  if (matches.length > 1) {
    return {
      ok: false,
      message: `Multiple active Members match "${name.trim()}" in ${actor.companyName}. Active Members: ${validNames}.`,
    };
  }

  return {
    ok: false,
    message: `Member "${name.trim()}" was not found in ${actor.companyName}. Valid active Members: ${validNames}.`,
  };
}

function formatServiceErrorForLlm(
  error: unknown,
  actor: AuthenticatedMember,
  action: string,
): string {
  if (error instanceof ServiceError) {
    if (error.code === "FORBIDDEN") {
      return `Permission denied (${actor.role}): ${error.message}.`;
    }
    if (error.code === "NOT_FOUND") {
      return `Not found while attempting to ${action}: ${error.message}.`;
    }
    return `Validation error while attempting to ${action}: ${error.message}.`;
  }
  return error instanceof Error ? error.message : String(error);
}

function formatTaskForTool(task: TaskView) {
  return {
    id: task.id,
    title: task.title,
    description: task.description,
    status: task.status,
    priority: task.priority,
    dueDate: task.dueDate,
    isOverdue: task.isOverdue,
    isDueToday: task.isDueToday,
    isSharedWithMe: task.isSharedWithMe,
    assignee: {
      id: task.assignee.id,
      name: task.assignee.name,
      role: task.assignee.role,
    },
    creator: {
      id: task.creator.id,
      name: task.creator.name,
      role: task.creator.role,
    },
  };
}

const AddTaskInputSchema = z
  .object({
    title: z.string().trim().min(1, "Task title is required").max(200),
    description: z.string().trim().max(2000).optional(),
    assignee_name: z.string().trim().min(1, "Assignee name is required"),
    due_date: CalendarDateSchema.optional(),
    priority: TaskPrioritySchema.optional().default("medium"),
  })
  .strict();

const CompleteTaskInputSchema = z
  .object({
    task_id: z.string().trim().min(1, "Task ID is required"),
  })
  .strict();

const UpdateTaskMcpInputSchema = z
  .object({
    task_id: z.string().trim().min(1, "Task ID is required"),
    status: TaskStatusSchema.optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    append_description: z
      .string()
      .trim()
      .min(1, "Text to append cannot be empty")
      .max(2000)
      .optional(),
  })
  .strict();

const ShareTaskMcpInputSchema = z
  .object({
    task_id: z.string().trim().min(1, "Task ID is required"),
    member_name: z.string().trim().min(1, "Member name is required"),
  })
  .strict();

const ReassignTaskInputSchema = z
  .object({
    task_id: z.string().trim().min(1, "Task ID is required"),
    new_assignee_name: z
      .string()
      .trim()
      .min(1, "New assignee name is required"),
  })
  .strict();

const GetTasksByMemberInputSchema = z
  .object({
    member_name: z.string().trim().min(1, "Member name is required"),
    status_filter: TaskStatusSchema.optional(),
  })
  .strict();

export function createTasksMcpServer(
  ctx: CoreContext,
  apiKey: string,
): McpServer {
  // Validate immediately so callers fail fast on startup or connection setup
  authenticateMcpApiKey(ctx, apiKey);

  // Re-verify on every request so soft-deleted Members or rotated API keys are rejected immediately
  const resolveActiveActor = (): AuthenticatedMember =>
    authenticateMcpApiKey(ctx, apiKey);

  function runTool(
    action: string,
    fn: (actor: AuthenticatedMember) => ReturnType<typeof toolJsonResult> | ReturnType<typeof toolErrorResult>,
  ) {
    let actor: AuthenticatedMember;
    try {
      actor = resolveActiveActor();
    } catch (error) {
      return toolErrorResult(
        error instanceof Error ? error.message : String(error),
      );
    }

    try {
      return fn(actor);
    } catch (error) {
      return toolErrorResult(formatServiceErrorForLlm(error, actor, action));
    }
  }

  const server = new McpServer({
    name: MCP_SERVER_NAME,
    version: MCP_SERVER_VERSION,
  });

  server.registerResource(
    "company-today",
    "todo://company/today",
    {
      title: "Company Today & Overdue Tasks",
      description:
        "Visible Tasks due today (including completed) and overdue (non-completed) grouped by assignee Member.",
      mimeType: "application/json",
    },
    async (uri) => {
      const actor = resolveActiveActor();
      return jsonResourceResult(uri, buildTodaySnapshot(ctx, actor));
    },
  );

  server.registerResource(
    "company-members",
    "todo://company/members",
    {
      title: "Company Members Directory",
      description:
        "All active Members in the caller's Company along with their Roles.",
      mimeType: "application/json",
    },
    async (uri) => {
      const actor = resolveActiveActor();
      const members = ctx.members.listMembers(actor).map((member) => ({
        id: member.id,
        name: member.name,
        role: member.role,
      }));
      return jsonResourceResult(uri, {
        company: {
          id: actor.companyId,
          name: actor.companyName,
        },
        members,
      });
    },
  );

  server.registerTool(
    "add_task",
    {
      title: "Add Task",
      description:
        "Create a new Task assigned to an active Company Member (matched case-insensitively), with optional description, due date, and priority, enforcing the caller's Role assignment ceiling.",
      inputSchema: AddTaskInputSchema,
    },
    async ({ title, description, assignee_name, due_date, priority }) =>
      runTool("create Task", (actor) => {
        const resolved = resolveMemberByName(ctx, actor, assignee_name);
        if (!resolved.ok) {
          return toolErrorResult(resolved.message);
        }

        const created = ctx.tasks.createTask(actor, {
          title,
          description: description ?? null,
          assignedId: resolved.member.id,
          dueDate: due_date ?? null,
          priority,
        });
        return toolJsonResult({
          message: `Created Task "${created.title}" assigned to ${created.assignee.name}.`,
          task: formatTaskForTool(created),
        });
      }),
  );

  server.registerTool(
    "complete_task",
    {
      title: "Complete Task",
      description:
        "Mark an editable Task as completed, enforcing Role and Task Share edit permissions.",
      inputSchema: CompleteTaskInputSchema,
    },
    async ({ task_id }) =>
      runTool("complete Task", (actor) => {
        const updated = ctx.tasks.updateTask(actor, task_id, {
          status: "completed",
        });
        return toolJsonResult({
          message: `Marked Task "${updated.title}" as completed.`,
          task: formatTaskForTool(updated),
        });
      }),
  );

  server.registerTool(
    "update_task",
    {
      title: "Update Task",
      description:
        "Update an editable Task's status (pending, in_progress, or completed) and/or replace or append to its description, enforcing Role and Task Share edit permissions.",
      inputSchema: UpdateTaskMcpInputSchema,
    },
    async ({ task_id, status, description, append_description }) =>
      runTool("update Task", (actor) => {
        if (
          status === undefined &&
          description === undefined &&
          append_description === undefined
        ) {
          return toolErrorResult(
            "Validation error while attempting to update Task: provide at least one of status, description, or append_description.",
          );
        }
        if (description !== undefined && append_description !== undefined) {
          return toolErrorResult(
            "Validation error while attempting to update Task: provide either description or append_description, not both.",
          );
        }

        let nextDescription = description;
        if (append_description !== undefined) {
          const existing = ctx.tasks.getTask(actor, task_id);
          nextDescription = existing.description
            ? `${existing.description}\n${append_description}`
            : append_description;
        }

        const updated = ctx.tasks.updateTask(actor, task_id, {
          ...(status !== undefined ? { status } : {}),
          ...(nextDescription !== undefined
            ? { description: nextDescription }
            : {}),
        });
        return toolJsonResult({
          message: `Updated Task "${updated.title}".`,
          task: formatTaskForTool(updated),
        });
      }),
  );

  server.registerTool(
    "share_task",
    {
      title: "Share Task",
      description:
        "Share an editable Task with another active Company Member (matched case-insensitively), granting them view and edit access via a Task Share.",
      inputSchema: ShareTaskMcpInputSchema,
    },
    async ({ task_id, member_name }) =>
      runTool("share Task", (actor) => {
        const resolved = resolveMemberByName(ctx, actor, member_name);
        if (!resolved.ok) {
          return toolErrorResult(resolved.message);
        }

        const result = ctx.tasks.shareTask(actor, task_id, {
          sharedWithId: resolved.member.id,
        });
        return toolJsonResult({
          message: result.created
            ? `Shared Task with ${result.share.sharedWith.name}.`
            : `Task is already shared with ${result.share.sharedWith.name}.`,
          created: result.created,
          share: {
            id: result.share.id,
            taskId: result.share.taskId,
            sharedWith: {
              id: result.share.sharedWith.id,
              name: result.share.sharedWith.name,
              role: result.share.sharedWith.role,
            },
            sharedBy: {
              id: result.share.sharedBy.id,
              name: result.share.sharedBy.name,
              role: result.share.sharedBy.role,
            },
            createdAt: result.share.createdAt,
          },
        });
      }),
  );

  server.registerTool(
    "reassign_task",
    {
      title: "Reassign Task",
      description:
        "Reassign an editable Task to another active Company Member (matched case-insensitively), enforcing edit and Role assignment permissions.",
      inputSchema: ReassignTaskInputSchema,
    },
    async ({ task_id, new_assignee_name }) =>
      runTool("reassign Task", (actor) => {
        const resolved = resolveMemberByName(ctx, actor, new_assignee_name);
        if (!resolved.ok) {
          return toolErrorResult(resolved.message);
        }

        const updated = ctx.tasks.updateTask(actor, task_id, {
          assignedId: resolved.member.id,
        });
        return toolJsonResult({
          message: `Reassigned Task "${updated.title}" to ${updated.assignee.name}.`,
          task: formatTaskForTool(updated),
        });
      }),
  );

  server.registerTool(
    "get_tasks_by_member",
    {
      title: "Get Tasks by Member",
      description:
        "List visible Tasks assigned to a Company Member (matched case-insensitively), with an optional status filter, respecting Role and Task Share visibility.",
      inputSchema: GetTasksByMemberInputSchema,
    },
    async ({ member_name, status_filter }) =>
      runTool("get Tasks by Member", (actor) => {
        const resolved = resolveMemberByName(ctx, actor, member_name);
        if (!resolved.ok) {
          return toolErrorResult(resolved.message);
        }

        const target = resolved.member;
        const { tasks } = ctx.tasks.listTasks(actor, {
          memberId: target.id,
          status: status_filter,
        });

        const restricted = !canViewAllTasksForMember(actor, target);
        let note: string | undefined;
        if (restricted) {
          note =
            tasks.length === 0
              ? `No visible Tasks found for ${target.name}. Visibility rules for your Role (${actor.role}) hide ${target.name}'s (${target.role}) Tasks unless you created them or they are explicitly shared with you via a Task Share.`
              : `Visibility rules for your Role (${actor.role}) only show ${target.name}'s (${target.role}) Tasks that you created or that are explicitly shared with you via a Task Share; other Tasks may be hidden.`;
        } else if (tasks.length === 0) {
          note = status_filter
            ? `No visible Tasks found for ${target.name} with status "${status_filter}".`
            : `No visible Tasks found for ${target.name}.`;
        }

        return toolJsonResult({
          member: {
            id: target.id,
            name: target.name,
            role: target.role,
          },
          ...(status_filter ? { statusFilter: status_filter } : {}),
          tasks: tasks.map(formatTaskForTool),
          ...(note ? { note } : {}),
        });
      }),
  );

  server.registerPrompt(
    "morning_briefing",
    {
      title: "Morning Briefing",
      description:
        "Generate a concise, encouraging daily summary of today's and overdue Tasks grouped by person, highlighting overdue and high-priority Tasks.",
    },
    async () => {
      const actor = resolveActiveActor();
      const snapshot = buildTodaySnapshot(ctx, actor);
      const snapshotJson = JSON.stringify(snapshot, null, 2);

      const promptText = [
        `You are preparing a morning briefing for ${actor.name} (${actor.role}) at ${actor.companyName} for ${snapshot.date} (${snapshot.timezone}).`,
        "",
        "Write a concise, encouraging daily summary grouped by person.",
        "- Highlight any overdue Tasks first so they get immediate attention.",
        "- Highlight high-priority Tasks clearly.",
        "- Acknowledge completed Tasks due today to celebrate progress.",
        "- If there are no visible Tasks for today or overdue, offer a brief encouraging note that the slate is clear.",
        "",
        "Here is the caller's visibility-scoped `todo://company/today` snapshot:",
        "```json",
        snapshotJson,
        "```",
      ].join("\n");

      return {
        description: `Morning briefing for ${actor.name} (${actor.companyName}) on ${snapshot.date}`,
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: promptText,
            },
          },
        ],
      };
    },
  );

  return server;
}
