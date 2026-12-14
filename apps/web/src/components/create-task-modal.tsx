"use client";

import { useId, useState, type FormEvent } from "react";
import type {
  MemberSummary,
  TaskPriority,
  TaskView,
} from "@tasks-mcp/core";
import { ModalDialog } from "./modal-dialog";

interface CreateTaskModalProps {
  open: boolean;
  onClose: () => void;
  defaultAssigneeId: string;
  assignableMembers: MemberSummary[];
  onCreated: (task: TaskView) => void;
}

export function CreateTaskModal({
  open,
  onClose,
  defaultAssigneeId,
  assignableMembers,
  onCreated,
}: CreateTaskModalProps) {
  const titleId = useId();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignedId, setAssignedId] = useState(
    assignableMembers.some((m) => m.id === defaultAssigneeId)
      ? defaultAssigneeId
      : (assignableMembers[0]?.id ?? ""),
  );
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [dueDate, setDueDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function resetAndClose() {
    setTitle("");
    setDescription("");
    setPriority("medium");
    setDueDate("");
    setError(null);
    setAssignedId(
      assignableMembers.some((m) => m.id === defaultAssigneeId)
        ? defaultAssigneeId
        : (assignableMembers[0]?.id ?? ""),
    );
    onClose();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/tasks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title,
          description: description.trim() === "" ? null : description,
          assignedId,
          priority,
          dueDate: dueDate === "" ? null : dueDate,
        }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        task?: TaskView;
        error?: string;
      };

      if (!response.ok || !body.task) {
        setError(body.error ?? "Unable to create Task");
        return;
      }

      onCreated(body.task);
      resetAndClose();
    } catch {
      setError("Network error while creating Task");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ModalDialog
      open={open}
      onClose={resetAndClose}
      titleId={titleId}
      variant="modal"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
        <h1 id={titleId} className="text-lg font-semibold text-slate-900">
          New Task
        </h1>
        <button
          type="button"
          onClick={resetAndClose}
          className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
          aria-label="Close new Task dialog"
        >
          Close
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        aria-labelledby={titleId}
        className="space-y-4 overflow-y-auto px-6 py-5"
      >
        <div>
          <label
            htmlFor="create-task-title"
            className="block text-sm font-medium text-slate-700"
          >
            Title <span aria-hidden="true" className="text-red-600">*</span>
          </label>
          <input
            id="create-task-title"
            name="title"
            type="text"
            required
            maxLength={200}
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Review Q2 roadmap"
            className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 shadow-xs focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div>
          <label
            htmlFor="create-task-description"
            className="block text-sm font-medium text-slate-700"
          >
            Description
          </label>
          <textarea
            id="create-task-description"
            name="description"
            rows={3}
            maxLength={4000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional context or acceptance criteria..."
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 shadow-xs focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="create-task-assignee"
              className="block text-sm font-medium text-slate-700"
            >
              Assignee <span aria-hidden="true" className="text-red-600">*</span>
            </label>
            <select
              id="create-task-assignee"
              name="assignedId"
              required
              value={assignedId}
              onChange={(e) => setAssignedId(e.target.value)}
              className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 shadow-xs focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              {assignableMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.role})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="create-task-priority"
              className="block text-sm font-medium text-slate-700"
            >
              Priority
            </label>
            <select
              id="create-task-priority"
              name="priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 shadow-xs focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="create-task-due-date"
            className="block text-sm font-medium text-slate-700"
          >
            Due date
          </label>
          <input
            id="create-task-due-date"
            name="dueDate"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 shadow-xs focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div aria-live="polite" className="min-h-5">
          {error ? (
            <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={resetAndClose}
            className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-11 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-500 disabled:opacity-60"
          >
            {submitting ? "Creating..." : "Create Task"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
