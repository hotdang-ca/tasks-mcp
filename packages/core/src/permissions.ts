import type { AuthenticatedMember, Role, TaskRecord } from "./schemas/index.js";

export interface AssignTarget {
  id: string;
  companyId: string;
  role: Role;
}

export function canViewTask(
  actor: AuthenticatedMember,
  task: TaskRecord,
  assigneeRole: Role | null,
  hasActiveShare: boolean,
): boolean {
  if (actor.companyId !== task.companyId) {
    return false;
  }
  if (actor.role === "owner") {
    return true;
  }
  if (actor.id === task.assignedId || actor.id === task.createdById) {
    return true;
  }
  if (hasActiveShare) {
    return true;
  }
  if (
    actor.role === "manager" &&
    (assigneeRole === "manager" || assigneeRole === "user")
  ) {
    return true;
  }
  return false;
}

export function canEditTask(
  actor: AuthenticatedMember,
  task: TaskRecord,
  assigneeRole: Role | null,
  hasActiveShare: boolean,
): boolean {
  if (actor.companyId !== task.companyId) {
    return false;
  }
  if (actor.role === "owner") {
    return true;
  }
  if (actor.id === task.assignedId || actor.id === task.createdById) {
    return true;
  }
  if (hasActiveShare) {
    return true;
  }
  if (actor.role === "manager" && assigneeRole === "user") {
    return true;
  }
  return false;
}

export function canAssignTo(
  actor: AuthenticatedMember,
  targetMember: AssignTarget,
): boolean {
  if (actor.companyId !== targetMember.companyId) {
    return false;
  }
  if (actor.role === "owner") {
    return true;
  }
  if (actor.role === "manager") {
    return targetMember.id === actor.id || targetMember.role === "user";
  }
  return targetMember.id === actor.id;
}

export function canReassignTask(
  actor: AuthenticatedMember,
  task: TaskRecord,
  assigneeRole: Role | null,
  hasActiveShare: boolean,
): boolean {
  if (actor.role === "user") {
    return false;
  }
  return canEditTask(actor, task, assigneeRole, hasActiveShare);
}

export function canSoftDeleteTask(
  actor: AuthenticatedMember,
  task: TaskRecord,
  assigneeRole: Role | null,
): boolean {
  if (actor.companyId !== task.companyId) {
    return false;
  }
  if (actor.role === "owner") {
    return true;
  }
  if (actor.id === task.createdById) {
    return true;
  }
  if (actor.role === "manager" && assigneeRole === "user") {
    return true;
  }
  return false;
}

export function canManageMembers(actor: AuthenticatedMember): boolean {
  return actor.role === "owner";
}
