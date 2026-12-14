"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type {
  AuthenticatedMember,
  MemberSummary,
  Role,
} from "@tasks-mcp/core";
import { AppNav } from "./app-nav";
import { ModalDialog } from "./modal-dialog";

interface TeamDirectoryProps {
  member: AuthenticatedMember;
  initialMembers: MemberSummary[];
}

const ROLE_BADGE_STYLES: Record<Role, string> = {
  owner: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  manager: "bg-amber-50 text-amber-800 ring-amber-200",
  user: "bg-slate-100 text-slate-700 ring-slate-200",
};

export function TeamDirectory({
  member,
  initialMembers,
}: TeamDirectoryProps) {
  const router = useRouter();
  const isOwner = member.role === "owner";

  const [members, setMembers] = useState<MemberSummary[]>(initialMembers);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Create Member modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<Role>("user");
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Edit Member modal state
  const [editingMember, setEditingMember] = useState<MemberSummary | null>(null);
  const [editName, setEditName] = useState("");
  const [editRole, setEditRole] = useState<Role>("user");
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Reset Password modal state
  const [resettingMember, setResettingMember] = useState<MemberSummary | null>(
    null,
  );
  const [resetPassword, setResetPassword] = useState("");
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  // Rotated API key display modal state
  const [rotatedKeyInfo, setRotatedKeyInfo] = useState<{
    memberName: string;
    apiKey: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [rotatingId, setRotatingId] = useState<string | null>(null);

  // Soft-delete confirmation modal state
  const [deletingMember, setDeletingMember] = useState<MemberSummary | null>(
    null,
  );
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function refreshMembers() {
    const res = await fetch("/api/members", { cache: "no-store" });
    if (res.ok) {
      const body = (await res.json()) as { members: MemberSummary[] };
      setMembers(body.members);
    }
  }

  async function handleCreateMember(e: FormEvent) {
    e.preventDefault();
    setCreateSubmitting(true);
    setCreateError(null);
    setStatusMessage(null);

    try {
      const res = await fetch("/api/members", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: newName,
          username: newUsername,
          password: newPassword,
          role: newRole,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        member?: MemberSummary;
        error?: string;
      };
      if (!res.ok) {
        setCreateError(body.error ?? "Unable to create Member");
        return;
      }

      setCreateOpen(false);
      setNewName("");
      setNewUsername("");
      setNewPassword("");
      setNewRole("user");
      setStatusMessage(`Added ${body.member?.name ?? "Member"} to the team.`);
      await refreshMembers();
    } catch {
      setCreateError("Network error while creating Member");
    } finally {
      setCreateSubmitting(false);
    }
  }

  function openEditModal(target: MemberSummary) {
    setEditingMember(target);
    setEditName(target.name);
    setEditRole(target.role);
    setEditError(null);
  }

  async function handleEditMember(e: FormEvent) {
    e.preventDefault();
    if (!editingMember) return;
    setEditSubmitting(true);
    setEditError(null);
    setStatusMessage(null);

    try {
      const res = await fetch(`/api/members/${editingMember.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: editName, role: editRole }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        member?: MemberSummary;
        error?: string;
      };
      if (!res.ok) {
        setEditError(body.error ?? "Unable to update Member");
        return;
      }

      const editedSelf = editingMember.id === member.id;
      setEditingMember(null);
      setStatusMessage(`Updated ${body.member?.name ?? "Member"}.`);
      await refreshMembers();
      if (editedSelf) {
        router.refresh();
      }
    } catch {
      setEditError("Network error while updating Member");
    } finally {
      setEditSubmitting(false);
    }
  }

  function openResetModal(target: MemberSummary) {
    setResettingMember(target);
    setResetPassword("");
    setResetError(null);
  }

  async function handleResetPassword(e: FormEvent) {
    e.preventDefault();
    if (!resettingMember) return;
    setResetSubmitting(true);
    setResetError(null);
    setStatusMessage(null);

    try {
      const res = await fetch(
        `/api/members/${resettingMember.id}/reset-password`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ newPassword: resetPassword }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setResetError(body.error ?? "Unable to reset password");
        return;
      }

      const name = resettingMember.name;
      setResettingMember(null);
      setResetPassword("");
      setStatusMessage(`Password reset for ${name}.`);
    } catch {
      setResetError("Network error while resetting password");
    } finally {
      setResetSubmitting(false);
    }
  }

  async function handleRotateApiKey(target: MemberSummary) {
    setRotatingId(target.id);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const res = await fetch(`/api/members/${target.id}/rotate-api-key`, {
        method: "POST",
      });
      const body = (await res.json().catch(() => ({}))) as {
        apiKey?: string;
        error?: string;
      };
      if (!res.ok || !body.apiKey) {
        setErrorMessage(body.error ?? "Unable to rotate API key");
        return;
      }

      setCopiedKey(false);
      setRotatedKeyInfo({ memberName: target.name, apiKey: body.apiKey });
      setStatusMessage(`Rotated MCP API key for ${target.name}.`);
    } catch {
      setErrorMessage("Network error while rotating API key");
    } finally {
      setRotatingId(null);
    }
  }

  async function handleCopyRotatedKey() {
    if (!rotatedKeyInfo) return;
    try {
      await navigator.clipboard.writeText(rotatedKeyInfo.apiKey);
      setCopiedKey(true);
    } catch {
      setCopiedKey(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingMember) return;
    setDeleteSubmitting(true);
    setDeleteError(null);
    setStatusMessage(null);

    try {
      const res = await fetch(`/api/members/${deletingMember.id}`, {
        method: "DELETE",
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setDeleteError(body.error ?? "Unable to remove Member");
        return;
      }

      const removedName = deletingMember.name;
      setDeletingMember(null);
      setStatusMessage(
        `Removed ${removedName}. Their sessions and MCP API key have been revoked.`,
      );
      await refreshMembers();
    } catch {
      setDeleteError("Network error while removing Member");
    } finally {
      setDeleteSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        <AppNav member={member} />

        <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
              {member.companyName}
            </p>
            <h1 className="mt-1 text-2xl font-semibold text-slate-900">
              Team Directory
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {isOwner
                ? "Manage active Company Members, Roles, passwords, and MCP API keys."
                : "View active Members in your Company. Only Owners can add or modify Members."}
            </p>
          </div>

          {isOwner ? (
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                setCreateOpen(true);
              }}
              className="min-h-11 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-500"
            >
              + Add Member
            </button>
          ) : null}
        </header>

        {statusMessage ? (
          <div
            role="status"
            aria-live="polite"
            className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          >
            {statusMessage}
          </div>
        ) : null}

        {errorMessage ? (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            {errorMessage}
          </div>
        ) : null}

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="team-directory-caption"
            className="members-table-wrapper"
          >
            <table className="members-table text-left text-sm">
              <caption
                id="team-directory-caption"
                className="mb-3 text-left text-sm font-semibold text-slate-800"
              >
                Active Company Members ({members.length})
              </caption>
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th scope="col" className="pb-3 pr-4">
                    Name
                  </th>
                  <th scope="col" className="pb-3 pr-4">
                    Username
                  </th>
                  <th scope="col" className="pb-3 pr-4">
                    Role
                  </th>
                  {isOwner ? (
                    <th scope="col" className="pb-3 text-right">
                      Actions
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {members.map((item) => {
                  const isSelf = item.id === member.id;
                  return (
                    <tr key={item.id}>
                      <th
                        scope="row"
                        className="py-3 pr-4 font-medium text-slate-900"
                      >
                        {item.name}
                        {isSelf ? (
                          <span className="ml-2 inline-flex items-center rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                            You
                          </span>
                        ) : null}
                      </th>
                      <td
                        data-label="Username"
                        className="py-3 pr-4 font-mono text-xs text-slate-600"
                      >
                        @{item.username}
                      </td>
                      <td data-label="Role" className="py-3 pr-4">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1 ring-inset ${ROLE_BADGE_STYLES[item.role]}`}
                        >
                          {item.role}
                        </span>
                      </td>
                      {isOwner ? (
                        <td
                          data-label="Actions"
                          className="py-3 text-left sm:text-right"
                        >
                          <div className="flex flex-wrap gap-2 sm:justify-end">
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              className="min-h-9 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => openResetModal(item)}
                              className="min-h-9 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Reset Password
                            </button>
                            <button
                              type="button"
                              disabled={rotatingId === item.id}
                              onClick={() => void handleRotateApiKey(item)}
                              className="min-h-9 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                            >
                              {rotatingId === item.id
                                ? "Rotating..."
                                : "Rotate Key"}
                            </button>
                            {!isSelf ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteError(null);
                                  setDeletingMember(item);
                                }}
                                className="min-h-9 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                              >
                                Remove
                              </button>
                            ) : null}
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Add Member Modal */}
        <ModalDialog
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          titleId="create-member-title"
        >
          <form
            aria-labelledby="create-member-title"
            onSubmit={handleCreateMember}
            className="flex flex-col gap-4 p-6"
          >
            <div className="flex items-center justify-between">
              <h2
                id="create-member-title"
                className="text-lg font-semibold text-slate-900"
              >
                Add Member
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg px-2 py-1 text-sm text-slate-500 hover:bg-slate-100"
              >
                Close
              </button>
            </div>

            {createError ? (
              <p
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
              >
                {createError}
              </p>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="new-member-name"
                className="text-sm font-medium text-slate-700"
              >
                Full Name <span aria-hidden="true">*</span>
              </label>
              <input
                id="new-member-name"
                name="name"
                type="text"
                required
                maxLength={120}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="min-h-11 rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="new-member-username"
                className="text-sm font-medium text-slate-700"
              >
                Username <span aria-hidden="true">*</span>
              </label>
              <input
                id="new-member-username"
                name="username"
                type="text"
                required
                minLength={2}
                maxLength={64}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-describedby="new-member-username-help"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                className="min-h-11 rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900"
              />
              <span
                id="new-member-username-help"
                className="text-xs text-slate-500"
              >
                Globally unique. Letters, numbers, dots, underscores, or hyphens.
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="new-member-password"
                className="text-sm font-medium text-slate-700"
              >
                Initial Password <span aria-hidden="true">*</span>
              </label>
              <input
                id="new-member-password"
                name="password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                aria-describedby="new-member-password-help"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="min-h-11 rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900"
              />
              <span
                id="new-member-password-help"
                className="text-xs text-slate-500"
              >
                At least 8 characters.
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="new-member-role"
                className="text-sm font-medium text-slate-700"
              >
                Role
              </label>
              <select
                id="new-member-role"
                name="role"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as Role)}
                className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900"
              >
                <option value="user">User</option>
                <option value="manager">Manager</option>
                <option value="owner">Owner</option>
              </select>
            </div>

            <div className="mt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="min-h-11 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createSubmitting}
                className="min-h-11 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {createSubmitting ? "Creating..." : "Create Member"}
              </button>
            </div>
          </form>
        </ModalDialog>

        {/* Edit Member Modal */}
        <ModalDialog
          open={editingMember !== null}
          onClose={() => setEditingMember(null)}
          titleId="edit-member-title"
        >
          <form
            aria-labelledby="edit-member-title"
            onSubmit={handleEditMember}
            className="flex flex-col gap-4 p-6"
          >
            <div className="flex items-center justify-between">
              <h2
                id="edit-member-title"
                className="text-lg font-semibold text-slate-900"
              >
                Edit Member
              </h2>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="rounded-lg px-2 py-1 text-sm text-slate-500 hover:bg-slate-100"
              >
                Close
              </button>
            </div>

            {editError ? (
              <p
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
              >
                {editError}
              </p>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="edit-member-name"
                className="text-sm font-medium text-slate-700"
              >
                Full Name <span aria-hidden="true">*</span>
              </label>
              <input
                id="edit-member-name"
                name="name"
                type="text"
                required
                maxLength={120}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="min-h-11 rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="edit-member-role"
                className="text-sm font-medium text-slate-700"
              >
                Role
              </label>
              <select
                id="edit-member-role"
                name="role"
                value={editRole}
                onChange={(e) => setEditRole(e.target.value as Role)}
                className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900"
              >
                <option value="user">User</option>
                <option value="manager">Manager</option>
                <option value="owner">Owner</option>
              </select>
            </div>

            <div className="mt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="min-h-11 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editSubmitting}
                className="min-h-11 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {editSubmitting ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </ModalDialog>

        {/* Reset Password Modal */}
        <ModalDialog
          open={resettingMember !== null}
          onClose={() => setResettingMember(null)}
          titleId="reset-password-title"
        >
          <form
            aria-labelledby="reset-password-title"
            onSubmit={handleResetPassword}
            className="flex flex-col gap-4 p-6"
          >
            <div className="flex items-center justify-between">
              <h2
                id="reset-password-title"
                className="text-lg font-semibold text-slate-900"
              >
                Reset Password
              </h2>
              <button
                type="button"
                onClick={() => setResettingMember(null)}
                className="rounded-lg px-2 py-1 text-sm text-slate-500 hover:bg-slate-100"
              >
                Close
              </button>
            </div>

            <p className="text-sm text-slate-600">
              Set a new password for{" "}
              <span className="font-semibold text-slate-900">
                {resettingMember?.name}
              </span>{" "}
              (@{resettingMember?.username}).
            </p>

            {resetError ? (
              <p
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
              >
                {resetError}
              </p>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="reset-member-password"
                className="text-sm font-medium text-slate-700"
              >
                New Password <span aria-hidden="true">*</span>
              </label>
              <input
                id="reset-member-password"
                name="newPassword"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                aria-describedby="reset-password-help"
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                className="min-h-11 rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900"
              />
              <span
                id="reset-password-help"
                className="text-xs text-slate-500"
              >
                At least 8 characters.
              </span>
            </div>

            <div className="mt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResettingMember(null)}
                className="min-h-11 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={resetSubmitting}
                className="min-h-11 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {resetSubmitting ? "Resetting..." : "Reset Password"}
              </button>
            </div>
          </form>
        </ModalDialog>

        {/* Rotated API Key Display Modal */}
        <ModalDialog
          open={rotatedKeyInfo !== null}
          onClose={() => setRotatedKeyInfo(null)}
          titleId="rotated-key-title"
        >
          <div className="flex flex-col gap-4 p-6">
            <h2
              id="rotated-key-title"
              className="text-lg font-semibold text-slate-900"
            >
              New MCP API Key
            </h2>
            <p className="text-sm text-slate-600">
              A new MCP API key has been generated for{" "}
              <span className="font-semibold text-slate-900">
                {rotatedKeyInfo?.memberName}
              </span>
              . Their previous key is no longer valid.
            </p>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs break-all text-slate-900">
              {rotatedKeyInfo?.apiKey}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => void handleCopyRotatedKey()}
                className="min-h-11 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                {copiedKey ? "Copied" : "Copy Key"}
              </button>
              <button
                type="button"
                onClick={() => setRotatedKeyInfo(null)}
                className="min-h-11 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
              >
                Done
              </button>
            </div>
          </div>
        </ModalDialog>

        {/* Soft-Delete Confirmation Modal */}
        <ModalDialog
          open={deletingMember !== null}
          onClose={() => setDeletingMember(null)}
          titleId="delete-member-title"
        >
          <div className="flex flex-col gap-4 p-6">
            <h2
              id="delete-member-title"
              className="text-lg font-semibold text-slate-900"
            >
              Remove Member
            </h2>
            <p className="text-sm text-slate-600">
              Are you sure you want to remove{" "}
              <span className="font-semibold text-slate-900">
                {deletingMember?.name}
              </span>{" "}
              (@{deletingMember?.username})? Their active web sessions and MCP
              API key will be immediately revoked, while historical Task records
              will be preserved.
            </p>
            {deleteError ? (
              <p
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
              >
                {deleteError}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingMember(null)}
                className="min-h-11 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteSubmitting}
                onClick={() => void handleConfirmDelete()}
                className="min-h-11 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {deleteSubmitting ? "Removing..." : "Remove Member"}
              </button>
            </div>
          </div>
        </ModalDialog>
      </main>
    </div>
  );
}
