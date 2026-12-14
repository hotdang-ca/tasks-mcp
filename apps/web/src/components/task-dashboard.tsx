"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AuthenticatedMember,
  MemberSummary,
  TaskBucket,
  TaskPriority,
  TaskStatus,
  TaskView,
} from "@tasks-mcp/core";
import { LogoutButton } from "./logout-button";
import { CreateTaskModal } from "./create-task-modal";
import { TaskDetailDrawer } from "./task-detail-drawer";

interface TaskDashboardProps {
  member: AuthenticatedMember;
  initialToday: string;
  initialTasks: TaskView[];
  companyMembers: MemberSummary[];
  assignableMembers: MemberSummary[];
}

const STATUS_LABELS: Record<TaskStatus, string> = {
  pending: "Pending",
  in_progress: "In Progress",
  completed: "Completed",
};

const PRIORITY_STYLES: Record<TaskPriority, string> = {
  high: "bg-rose-50 text-rose-700 ring-rose-200",
  medium: "bg-amber-50 text-amber-800 ring-amber-200",
  low: "bg-slate-100 text-slate-700 ring-slate-200",
};

const STATUS_STYLES: Record<TaskStatus, string> = {
  pending: "bg-slate-100 text-slate-700",
  in_progress: "bg-sky-50 text-sky-700",
  completed: "bg-emerald-50 text-emerald-700",
};

export function TaskDashboard({
  member,
  initialToday,
  initialTasks,
  companyMembers,
  assignableMembers,
}: TaskDashboardProps) {
  const [today, setToday] = useState(initialToday);
  const [tasks, setTasks] = useState<TaskView[]>(initialTasks);
  const [bucket, setBucket] = useState<TaskBucket>("all");
  const [statusFilter, setStatusFilter] = useState<TaskStatus | "">("");
  const [memberFilter, setMemberFilter] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [togglingIds, setTogglingIds] = useState<Set<string>>(new Set());
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<TaskView | null>(null);

  const isFirstRender = useRef(true);

  const fetchTasks = useCallback(
    async (
      nextBucket: TaskBucket,
      nextStatus: TaskStatus | "",
      nextMemberId: string,
    ) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (nextBucket !== "all") params.set("bucket", nextBucket);
        if (nextStatus !== "") params.set("status", nextStatus);
        if (nextMemberId !== "") params.set("memberId", nextMemberId);

        const query = params.toString();
        const url = query ? `/api/tasks?${query}` : "/api/tasks";
        const response = await fetch(url, { cache: "no-store" });
        const body = (await response.json().catch(() => ({}))) as {
          today?: string;
          tasks?: TaskView[];
          error?: string;
        };

        if (!response.ok || !body.tasks) {
          setError(body.error ?? "Unable to load Tasks");
          return;
        }

        if (body.today) setToday(body.today);
        setTasks(body.tasks);
      } catch {
        setError("Network error while loading Tasks");
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    void fetchTasks(bucket, statusFilter, memberFilter);
  }, [bucket, statusFilter, memberFilter, fetchTasks]);

  async function handleQuickToggle(task: TaskView) {
    if (!task.permissions.canEdit) return;
    const nextStatus: TaskStatus =
      task.status === "completed" ? "pending" : "completed";

    setTogglingIds((prev) => new Set(prev).add(task.id));
    setError(null);
    try {
      const response = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        setError(body.error ?? "Unable to update Task status");
        return;
      }

      await fetchTasks(bucket, statusFilter, memberFilter);
    } catch {
      setError("Network error while updating Task status");
    } finally {
      setTogglingIds((prev) => {
        const next = new Set(prev);
        next.delete(task.id);
        return next;
      });
    }
  }

  function refreshCurrentView() {
    void fetchTasks(bucket, statusFilter, memberFilter);
  }

  const hasActiveFilters =
    bucket !== "all" || statusFilter !== "" || memberFilter !== "";

  return (
    <div className="min-h-screen bg-slate-50">
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
              {member.companyName} · {today}
            </p>
            <h1 className="mt-1 truncate text-2xl font-semibold text-slate-900">
              Tasks Dashboard
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Signed in as{" "}
              <span className="font-medium text-slate-800">{member.name}</span>{" "}
              <span className="text-slate-400">(@{member.username})</span> ·{" "}
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium capitalize text-slate-800">
                {member.role}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="min-h-11 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-500"
            >
              + New Task
            </button>
            <LogoutButton />
          </div>
        </header>

        <search
          aria-label="Filter Tasks"
          className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div
              role="group"
              aria-label="Date bucket filter"
              className="inline-flex rounded-xl bg-slate-100 p-1"
            >
              {(
                [
                  { value: "all", label: "All" },
                  { value: "today", label: "Today" },
                  { value: "overdue", label: "Overdue" },
                ] as const
              ).map((option) => {
                const active = bucket === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setBucket(option.value)}
                    className={`min-h-10 flex-1 rounded-lg px-4 py-1.5 text-sm font-medium transition sm:flex-none ${
                      active
                        ? "bg-white text-indigo-700 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:items-end">
              <div>
                <label
                  htmlFor="filter-status"
                  className="block text-xs font-medium text-slate-600"
                >
                  Status
                </label>
                <select
                  id="filter-status"
                  name="status"
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as TaskStatus | "")
                  }
                  className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 shadow-xs focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 sm:text-sm"
                >
                  <option value="">All statuses</option>
                  <option value="pending">Pending</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="filter-member"
                  className="block text-xs font-medium text-slate-600"
                >
                  Member
                </label>
                <select
                  id="filter-member"
                  name="memberId"
                  value={memberFilter}
                  onChange={(e) => setMemberFilter(e.target.value)}
                  className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 shadow-xs focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 sm:text-sm"
                >
                  <option value="">All Members</option>
                  {companyMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.role})
                    </option>
                  ))}
                </select>
              </div>

              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={() => {
                    setBucket("all");
                    setStatusFilter("");
                    setMemberFilter("");
                  }}
                  className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  Reset
                </button>
              ) : null}
            </div>
          </div>
        </search>

        <div aria-live="polite" className="mt-4">
          {error ? (
            <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </p>
          ) : null}
        </div>

        <section aria-label="Task list" className="mt-4">
          <div className="mb-3 flex items-center justify-between text-xs font-medium text-slate-500">
            <span>
              {loading
                ? "Refreshing Tasks..."
                : `${tasks.length} ${tasks.length === 1 ? "Task" : "Tasks"}`}
            </span>
          </div>

          {tasks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
              <p className="text-base font-medium text-slate-900">
                No matching Tasks
              </p>
              <p className="mt-1 text-sm text-slate-600">
                {hasActiveFilters
                  ? "Try adjusting or resetting your filters."
                  : "Create your first Task to get started."}
              </p>
              {!hasActiveFilters ? (
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="mt-4 min-h-11 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-500"
                >
                  + New Task
                </button>
              ) : null}
            </div>
          ) : (
            <ul className="space-y-3">
              {tasks.map((task) => {
                const isCompleted = task.status === "completed";
                const isToggling = togglingIds.has(task.id);

                return (
                  <li
                    key={task.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-slate-300"
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        disabled={!task.permissions.canEdit || isToggling}
                        onClick={() => void handleQuickToggle(task)}
                        aria-label={
                          isCompleted
                            ? `Mark "${task.title}" as pending`
                            : `Mark "${task.title}" as completed`
                        }
                        title={
                          task.permissions.canEdit
                            ? isCompleted
                              ? "Mark as pending"
                              : "Mark as completed"
                            : "View-only Task"
                        }
                        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold transition ${
                          isCompleted
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-slate-300 bg-white text-transparent hover:border-indigo-500"
                        } disabled:cursor-not-allowed disabled:opacity-50`}
                      >
                        ✓
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedTask(task)}
                            className={`text-left text-base font-semibold transition hover:text-indigo-600 ${
                              isCompleted
                                ? "text-slate-400 line-through"
                                : "text-slate-900"
                            }`}
                          >
                            {task.title}
                          </button>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1 ring-inset ${PRIORITY_STYLES[task.priority]}`}
                            >
                              {task.priority}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[task.status]}`}
                            >
                              {STATUS_LABELS[task.status]}
                            </span>
                          </div>
                        </div>

                        {task.description ? (
                          <p className="mt-1 line-clamp-2 text-sm text-slate-600">
                            {task.description}
                          </p>
                        ) : null}

                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
                          <span>
                            Assigned to{" "}
                            <span className="font-medium text-slate-800">
                              {task.assignee.name}
                            </span>
                          </span>

                          {task.dueDate ? (
                            <span
                              className={
                                task.isOverdue
                                  ? "font-semibold text-rose-700"
                                  : task.isDueToday
                                    ? "font-semibold text-indigo-700"
                                    : "text-slate-600"
                              }
                            >
                              {task.isOverdue
                                ? `Overdue · ${task.dueDate}`
                                : task.isDueToday
                                  ? `Due today · ${task.dueDate}`
                                  : `Due ${task.dueDate}`}
                            </span>
                          ) : (
                            <span className="text-slate-400">No due date</span>
                          )}

                          {task.isSharedWithMe ? (
                            <span className="inline-flex items-center rounded-full bg-violet-100 px-2.5 py-0.5 font-medium text-violet-700 ring-1 ring-inset ring-violet-200">
                              Shared with you
                            </span>
                          ) : null}

                          {!task.permissions.canEdit ? (
                            <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                              View only
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>

      <CreateTaskModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        defaultAssigneeId={member.id}
        assignableMembers={assignableMembers}
        onCreated={refreshCurrentView}
      />

      <TaskDetailDrawer
        task={selectedTask}
        currentMemberId={member.id}
        companyMembers={companyMembers}
        onClose={() => setSelectedTask(null)}
        assignableMembers={assignableMembers}
        onUpdated={refreshCurrentView}
        onDeleted={refreshCurrentView}
        onSharesChanged={refreshCurrentView}
      />
    </div>
  );
}
