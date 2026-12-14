"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import type {
  MemberSummary,
  TaskPriority,
  TaskStatus,
  TaskView,
} from "@tasks-mcp/core";
import { ModalDialog } from "./modal-dialog";
import { TaskSharesSection } from "./task-shares-section";

interface TaskDetailDrawerProps {
  task: TaskView | null;
  currentMemberId: string;
  companyMembers: MemberSummary[];
  onClose: () => void;
  assignableMembers: MemberSummary[];
  onUpdated: (task: TaskView) => void;
  onDeleted: (taskId: string) => void;
  onSharesChanged?: () => void;
}

export function TaskDetailDrawer({
  task,
  currentMemberId,
  companyMembers,
  onClose,
  assignableMembers,
  onUpdated,
  onDeleted,
  onSharesChanged,
}: TaskDetailDrawerProps) {
  const titleId = useId();
  const formId = useId();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<TaskStatus>("pending");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [dueDate, setDueDate] = useState("");
  const [assignedId, setAssignedId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!task) return;
    setTitle(task.title);
    setDescription(task.description ?? "");
    setStatus(task.status);
    setPriority(task.priority);
    setDueDate(task.dueDate ?? "");
    setAssignedId(task.assignee.id);
    setError(null);
    setConfirmingDelete(false);
  }, [task]);

  const canEdit = task?.permissions.canEdit ?? false;
  const canReassign = task?.permissions.canReassign ?? false;
  const canSoftDelete = task?.permissions.canSoftDelete ?? false;

  // Include current assignee in the dropdown options even if not in assignableMembers
  // so the current value always renders cleanly.
  const assigneeOptions: Array<{ id: string; name: string; role: string }> =
    task
      ? [
          ...(assignableMembers.some((m) => m.id === task.assignee.id)
            ? []
            : [
                {
                  id: task.assignee.id,
                  name: task.assignee.name,
                  role: task.assignee.role,
                },
              ]),
          ...assignableMembers.map((m) => ({
            id: m.id,
            name: m.name,
            role: m.role,
          })),
        ]
      : [];

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!task || !canEdit) return;
    setError(null);
    setSaving(true);

    try {
      const payload: Record<string, unknown> = {
        title,
        description: description.trim() === "" ? null : description,
        status,
        priority,
        dueDate: dueDate === "" ? null : dueDate,
      };
      if (canReassign && assignedId !== task.assignee.id) {
        payload.assignedId = assignedId;
      }

      const response = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });

      const body = (await response.json().catch(() => ({}))) as {
        task?: TaskView;
        error?: string;
      };

      if (!response.ok || !body.task) {
        setError(body.error ?? "Unable to update Task");
        return;
      }

      onUpdated(body.task);
      onClose();
    } catch {
      setError("Network error while saving Task");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!task || !canSoftDelete) return;
    setError(null);
    setDeleting(true);

    try {
      const response = await fetch(`/api/tasks/${task.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        setError(body.error ?? "Unable to delete Task");
        return;
      }

      onDeleted(task.id);
      onClose();
    } catch {
      setError("Network error while deleting Task");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <ModalDialog
      open={task !== null}
      onClose={onClose}
      titleId={titleId}
      variant="drawer"
    >
      {task ? (
        <>
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
            <div className="min-w-0">
              <h1
                id={titleId}
                className="truncate text-lg font-semibold text-slate-900"
              >
                {canEdit ? "Edit Task" : "Task Details"}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span>Created by {task.creator.name}</span>
                {task.isSharedWithMe ? (
                  <span className="rounded-full bg-violet-100 px-2 py-0.5 font-medium text-violet-700">
                    Shared with you
                  </span>
                ) : null}
                {!canEdit ? (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                    View only
                  </span>
                ) : null}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
              aria-label="Close Task details"
            >
              Close
            </button>
          </div>

          <div className="flex flex-1 flex-col overflow-y-auto px-6 py-5">
            <form
              id={formId}
              onSubmit={handleSave}
              aria-labelledby={titleId}
              className="space-y-4"
            >
              <div>
                <label
                  htmlFor="detail-task-title"
                  className="block text-sm font-medium text-slate-700"
                >
                  Title
                </label>
                <input
                  id="detail-task-title"
                  name="title"
                  type="text"
                  required
                  maxLength={200}
                  disabled={!canEdit}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 shadow-xs focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50 disabled:text-slate-600"
                />
              </div>

              <div>
                <label
                  htmlFor="detail-task-description"
                  className="block text-sm font-medium text-slate-700"
                >
                  Description
                </label>
                <textarea
                  id="detail-task-description"
                  name="description"
                  rows={4}
                  maxLength={4000}
                  disabled={!canEdit}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={canEdit ? "Add details..." : "No description"}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 shadow-xs focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50 disabled:text-slate-600"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="detail-task-status"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Status
                  </label>
                  <select
                    id="detail-task-status"
                    name="status"
                    disabled={!canEdit}
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TaskStatus)}
                    className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 shadow-xs focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50 disabled:text-slate-600"
                  >
                    <option value="pending">Pending</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="detail-task-priority"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Priority
                  </label>
                  <select
                    id="detail-task-priority"
                    name="priority"
                    disabled={!canEdit}
                    value={priority}
                    onChange={(e) =>
                      setPriority(e.target.value as TaskPriority)
                    }
                    className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 shadow-xs focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50 disabled:text-slate-600"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="detail-task-assignee"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Assignee
                  </label>
                  <select
                    id="detail-task-assignee"
                    name="assignedId"
                    disabled={!canReassign}
                    value={assignedId}
                    onChange={(e) => setAssignedId(e.target.value)}
                    className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 shadow-xs focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50 disabled:text-slate-600"
                  >
                    {assigneeOptions.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.role})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="detail-task-due-date"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Due date
                  </label>
                  <input
                    id="detail-task-due-date"
                    name="dueDate"
                    type="date"
                    disabled={!canEdit}
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 shadow-xs focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50 disabled:text-slate-600"
                  />
                </div>
              </div>

              <div aria-live="polite" className="min-h-5">
                {error ? (
                  <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
                    {error}
                  </p>
                ) : null}
              </div>
            </form>

            <TaskSharesSection
              taskId={task.id}
              canEdit={canEdit}
              currentMemberId={currentMemberId}
              companyMembers={companyMembers}
              onSharesChanged={onSharesChanged}
              onSelfShareRevoked={onClose}
            />

            <div className="mt-auto space-y-4 border-t border-slate-200 pt-4">
              {canSoftDelete ? (
                <div className="rounded-lg border border-red-100 bg-red-50/50 p-3">
                  {confirmingDelete ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-red-800">
                        Delete this Task?
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleDelete}
                          disabled={deleting}
                          className="min-h-10 rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-red-500 disabled:opacity-60"
                        >
                          {deleting ? "Deleting..." : "Confirm delete"}
                        </button>
                        <button
                          type="button"
                          autoFocus
                          onClick={() => setConfirmingDelete(false)}
                          className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmingDelete(true)}
                      className="text-sm font-medium text-red-700 hover:text-red-800"
                    >
                      Delete Task
                    </button>
                  )}
                </div>
              ) : null}

              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  {canEdit ? "Cancel" : "Close"}
                </button>
                {canEdit ? (
                  <button
                    type="submit"
                    form={formId}
                    disabled={saving}
                    className="min-h-11 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-500 disabled:opacity-60"
                  >
                    {saving ? "Saving..." : "Save changes"}
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </>
      ) : null}
    </ModalDialog>
  );
}
