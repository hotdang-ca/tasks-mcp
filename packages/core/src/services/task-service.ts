import crypto from "node:crypto";
import { getTodayDate, type Clock } from "../date.js";
import { ServiceError } from "../errors.js";
import {
  canAssignTo,
  canEditTask,
  canReassignTask,
  canSoftDeleteTask,
  canViewTask,
} from "../permissions.js";
import type {
  Repositories,
  UpdateTaskRecordPatch,
} from "../repositories/types.js";
import {
  CreateTaskInputSchema,
  ListTasksFilterSchema,
  UpdateTaskInputSchema,
  type AuthenticatedMember,
  type CreateTaskServiceInput,
  type ListTasksFilter,
  type ListTasksResult,
  type MemberRecord,
  type MemberSummary,
  type TaskMemberRef,
  type TaskPriority,
  type TaskRecord,
  type TaskView,
  type UpdateTaskServiceInput,
} from "../schemas/index.js";

const PRIORITY_RANK: Record<TaskPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export interface TaskService {
  listTasks(
    actor: AuthenticatedMember,
    filter?: ListTasksFilter,
  ): ListTasksResult;
  getTask(actor: AuthenticatedMember, taskId: string): TaskView;
  createTask(
    actor: AuthenticatedMember,
    input: CreateTaskServiceInput,
  ): TaskView;
  updateTask(
    actor: AuthenticatedMember,
    taskId: string,
    input: UpdateTaskServiceInput,
  ): TaskView;
  softDeleteTask(actor: AuthenticatedMember, taskId: string): void;
  listAssignableMembers(actor: AuthenticatedMember): MemberSummary[];
  listCompanyMembers(actor: AuthenticatedMember): MemberSummary[];
}

function toMemberSummary(member: MemberRecord): MemberSummary {
  return {
    id: member.id,
    companyId: member.companyId,
    name: member.name,
    username: member.username,
    role: member.role,
    createdAt: member.createdAt,
  };
}

function toMemberRef(
  member: MemberRecord | undefined,
  fallbackId: string,
): TaskMemberRef {
  if (!member) {
    return {
      id: fallbackId,
      name: "Former Member",
      username: "unknown",
      role: "user",
    };
  }
  return {
    id: member.id,
    name: member.name,
    username: member.username,
    role: member.role,
  };
}

function formatZodError(issues: Array<{ message: string }>): string {
  return issues.map((issue) => issue.message).join("; ");
}

function sortTasks(tasks: TaskView[]): TaskView[] {
  return [...tasks].sort((a, b) => {
    const aCompleted = a.status === "completed" ? 1 : 0;
    const bCompleted = b.status === "completed" ? 1 : 0;
    if (aCompleted !== bCompleted) return aCompleted - bCompleted;

    if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
      return a.dueDate.localeCompare(b.dueDate);
    }
    if (a.dueDate && !b.dueDate) return -1;
    if (!a.dueDate && b.dueDate) return 1;

    const prioDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (prioDiff !== 0) return prioDiff;

    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function createTaskService(
  repositories: Repositories,
  clock: Clock,
  timeZone?: string,
): TaskService {
  function buildTaskView(
    actor: AuthenticatedMember,
    task: TaskRecord,
    memberMap: Map<string, MemberRecord>,
    hasActiveShare: boolean,
    today: string,
  ): TaskView {
    const assigneeRecord = memberMap.get(task.assignedId);
    const creatorRecord = memberMap.get(task.createdById);
    const assigneeRole = assigneeRecord?.role ?? null;

    const editable = canEditTask(actor, task, assigneeRole, hasActiveShare);
    const reassignable = canReassignTask(
      actor,
      task,
      assigneeRole,
      hasActiveShare,
    );
    const deletable = canSoftDeleteTask(actor, task, assigneeRole);

    const isDueToday = task.dueDate === today;
    const isOverdue =
      task.dueDate !== null &&
      task.dueDate < today &&
      task.status !== "completed";

    return {
      id: task.id,
      companyId: task.companyId,
      title: task.title,
      description: task.description,
      status: task.status,
      priority: task.priority,
      dueDate: task.dueDate,
      isOverdue,
      isDueToday,
      isSharedWithMe: hasActiveShare,
      assignee: toMemberRef(assigneeRecord, task.assignedId),
      creator: toMemberRef(creatorRecord, task.createdById),
      createdAt: task.createdAt,
      permissions: {
        canEdit: editable,
        canReassign: reassignable,
        canSoftDelete: deletable,
      },
    };
  }

  function loadCompanyMemberMap(companyId: string): Map<string, MemberRecord> {
    const members = repositories.members.listByCompanyIncludingDeleted(companyId);
    return new Map(members.map((m) => [m.id, m]));
  }

  function resolveAssignableMember(
    actor: AuthenticatedMember,
    assignedId: string,
    action: "assign" | "reassign",
  ): MemberRecord {
    const target = repositories.members.findById(assignedId);
    if (!target || target.companyId !== actor.companyId) {
      throw new ServiceError(
        "VALIDATION_ERROR",
        "Assignee must be an active Member in your Company",
      );
    }
    if (!canAssignTo(actor, target)) {
      throw new ServiceError(
        "FORBIDDEN",
        `Role '${actor.role}' cannot ${action} a Task to ${target.name} (${target.role})`,
      );
    }
    return target;
  }

  return {
    listTasks(
      actor: AuthenticatedMember,
      filter: ListTasksFilter = {},
    ): ListTasksResult {
      const parsedFilter = ListTasksFilterSchema.safeParse(filter);
      if (!parsedFilter.success) {
        throw new ServiceError(
          "VALIDATION_ERROR",
          formatZodError(parsedFilter.error.issues),
        );
      }

      const { bucket = "all", status, memberId } = parsedFilter.data;
      const today = getTodayDate(clock, timeZone);
      const companyTasks = repositories.tasks.listByCompany(actor.companyId);
      const memberMap = loadCompanyMemberMap(actor.companyId);
      const sharedTaskIds = new Set(
        repositories.taskShares
          .listActiveByMember(actor.id)
          .map((share) => share.taskId),
      );

      const visibleViews: TaskView[] = [];
      for (const task of companyTasks) {
        const assigneeRole = memberMap.get(task.assignedId)?.role ?? null;
        const hasActiveShare = sharedTaskIds.has(task.id);
        if (!canViewTask(actor, task, assigneeRole, hasActiveShare)) {
          continue;
        }

        const view = buildTaskView(
          actor,
          task,
          memberMap,
          hasActiveShare,
          today,
        );

        if (bucket === "today" && !view.isDueToday) continue;
        if (bucket === "overdue" && !view.isOverdue) continue;
        if (status && view.status !== status) continue;
        if (memberId && view.assignee.id !== memberId) continue;

        visibleViews.push(view);
      }

      return {
        today,
        tasks: sortTasks(visibleViews),
      };
    },

    getTask(actor: AuthenticatedMember, taskId: string): TaskView {
      const task = repositories.tasks.findById(taskId, actor.companyId);
      if (!task) {
        throw new ServiceError("NOT_FOUND", "Task not found");
      }

      const memberMap = loadCompanyMemberMap(actor.companyId);
      const assigneeRole = memberMap.get(task.assignedId)?.role ?? null;
      const hasActiveShare = repositories.taskShares.hasActiveShare(
        task.id,
        actor.id,
      );

      if (!canViewTask(actor, task, assigneeRole, hasActiveShare)) {
        throw new ServiceError(
          "FORBIDDEN",
          "You do not have permission to view this Task",
        );
      }

      const today = getTodayDate(clock, timeZone);
      return buildTaskView(actor, task, memberMap, hasActiveShare, today);
    },

    createTask(
      actor: AuthenticatedMember,
      input: CreateTaskServiceInput,
    ): TaskView {
      const parsed = CreateTaskInputSchema.safeParse(input);
      if (!parsed.success) {
        throw new ServiceError(
          "VALIDATION_ERROR",
          formatZodError(parsed.error.issues),
        );
      }

      const assignee = resolveAssignableMember(
        actor,
        parsed.data.assignedId,
        "assign",
      );

      const nowIso = clock().toISOString();
      const created = repositories.tasks.create({
        id: crypto.randomUUID(),
        companyId: actor.companyId,
        title: parsed.data.title,
        description: parsed.data.description ?? null,
        assignedId: assignee.id,
        createdById: actor.id,
        status: parsed.data.status ?? "pending",
        priority: parsed.data.priority ?? "medium",
        dueDate: parsed.data.dueDate ?? null,
        createdAt: nowIso,
        createdBy: actor.id,
      });

      const memberMap = loadCompanyMemberMap(actor.companyId);
      const today = getTodayDate(clock, timeZone);
      return buildTaskView(actor, created, memberMap, false, today);
    },

    updateTask(
      actor: AuthenticatedMember,
      taskId: string,
      input: UpdateTaskServiceInput,
    ): TaskView {
      const parsed = UpdateTaskInputSchema.safeParse(input);
      if (!parsed.success) {
        throw new ServiceError(
          "VALIDATION_ERROR",
          formatZodError(parsed.error.issues),
        );
      }

      const task = repositories.tasks.findById(taskId, actor.companyId);
      if (!task) {
        throw new ServiceError("NOT_FOUND", "Task not found");
      }

      const memberMap = loadCompanyMemberMap(actor.companyId);
      const assigneeRole = memberMap.get(task.assignedId)?.role ?? null;
      const hasActiveShare = repositories.taskShares.hasActiveShare(
        task.id,
        actor.id,
      );

      if (!canEditTask(actor, task, assigneeRole, hasActiveShare)) {
        throw new ServiceError(
          "FORBIDDEN",
          "You do not have permission to edit this Task",
        );
      }

      const patch: UpdateTaskRecordPatch = {};
      if (parsed.data.title !== undefined) patch.title = parsed.data.title;
      if (parsed.data.description !== undefined) {
        patch.description = parsed.data.description;
      }
      if (parsed.data.status !== undefined) patch.status = parsed.data.status;
      if (parsed.data.priority !== undefined) {
        patch.priority = parsed.data.priority;
      }
      if (parsed.data.dueDate !== undefined) {
        patch.dueDate = parsed.data.dueDate;
      }

      if (
        parsed.data.assignedId !== undefined &&
        parsed.data.assignedId !== task.assignedId
      ) {
        const newAssignee = resolveAssignableMember(
          actor,
          parsed.data.assignedId,
          "reassign",
        );
        patch.assignedId = newAssignee.id;
      }

      const updated =
        Object.keys(patch).length > 0
          ? repositories.tasks.update(task.id, actor.companyId, patch)
          : task;

      if (!updated) {
        throw new ServiceError("NOT_FOUND", "Task not found");
      }

      const today = getTodayDate(clock, timeZone);
      return buildTaskView(actor, updated, memberMap, hasActiveShare, today);
    },

    softDeleteTask(actor: AuthenticatedMember, taskId: string): void {
      const task = repositories.tasks.findById(taskId, actor.companyId);
      if (!task) {
        throw new ServiceError("NOT_FOUND", "Task not found");
      }

      const assignee = repositories.members.findByIdInCompanyIncludingDeleted(
        task.assignedId,
        actor.companyId,
      );
      const assigneeRole = assignee?.role ?? null;

      if (!canSoftDeleteTask(actor, task, assigneeRole)) {
        throw new ServiceError(
          "FORBIDDEN",
          "You do not have permission to delete this Task",
        );
      }

      const deleted = repositories.tasks.softDelete(
        task.id,
        actor.companyId,
        clock().toISOString(),
      );
      if (!deleted) {
        throw new ServiceError("NOT_FOUND", "Task not found");
      }
    },

    listAssignableMembers(actor: AuthenticatedMember): MemberSummary[] {
      return repositories.members
        .listByCompany(actor.companyId)
        .filter((member) => canAssignTo(actor, member))
        .map(toMemberSummary);
    },

    listCompanyMembers(actor: AuthenticatedMember): MemberSummary[] {
      return repositories.members
        .listByCompany(actor.companyId)
        .map(toMemberSummary);
    },
  };
}
