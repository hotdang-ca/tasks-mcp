"use client";

import { useEffect, useId, useState } from "react";
import type { MemberSummary, TaskShareView } from "@tasks-mcp/core";

interface TaskSharesSectionProps {
  taskId: string;
  canEdit: boolean;
  currentMemberId: string;
  companyMembers: MemberSummary[];
  onSharesChanged?: () => void;
  onSelfShareRevoked?: () => void;
}

export function TaskSharesSection({
  taskId,
  canEdit,
  currentMemberId,
  companyMembers,
  onSharesChanged,
  onSelfShareRevoked,
}: TaskSharesSectionProps) {
  const headingId = useId();
  const [shares, setShares] = useState<TaskShareView[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [sharing, setSharing] = useState(false);
  const [revokingShareId, setRevokingShareId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setSelectedMemberId("");

    fetch(`/api/tasks/${taskId}/shares`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const body = (await response.json().catch(() => ({}))) as {
          shares?: TaskShareView[];
          error?: string;
        };
        if (!response.ok || !body.shares) {
          setError(body.error ?? "Unable to load Task Shares");
          return;
        }
        setShares(body.shares);
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setError("Network error while loading Task Shares");
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [taskId]);

  const shareableMembers = companyMembers.filter(
    (m) =>
      m.id !== currentMemberId && !shares.some((s) => s.sharedWith.id === m.id),
  );

  async function handleAddShare() {
    if (!canEdit || !selectedMemberId) return;
    setError(null);
    setSharing(true);

    try {
      const response = await fetch(`/api/tasks/${taskId}/shares`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sharedWithId: selectedMemberId }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        share?: TaskShareView;
        error?: string;
      };

      if (!response.ok || !body.share) {
        setError(body.error ?? "Unable to share Task");
        return;
      }

      const addedShare = body.share;
      setShares((prev) =>
        prev.some((s) => s.id === addedShare.id) ? prev : [...prev, addedShare],
      );
      setSelectedMemberId("");
      onSharesChanged?.();
    } catch {
      setError("Network error while sharing Task");
    } finally {
      setSharing(false);
    }
  }

  async function handleRevokeShare(share: TaskShareView) {
    if (!canEdit) return;
    setError(null);
    setRevokingShareId(share.id);

    try {
      const response = await fetch(`/api/tasks/${taskId}/shares/${share.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        setError(body.error ?? "Unable to revoke Task Share");
        return;
      }

      setShares((prev) => prev.filter((s) => s.id !== share.id));
      onSharesChanged?.();
      if (share.sharedWith.id === currentMemberId) {
        onSelfShareRevoked?.();
      }
    } catch {
      setError("Network error while revoking Task Share");
    } finally {
      setRevokingShareId(null);
    }
  }

  return (
    <section
      aria-labelledby={headingId}
      className="mt-6 border-t border-slate-200 pt-5"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id={headingId} className="text-sm font-semibold text-slate-900">
          Task Shares
        </h2>
        <span className="text-xs text-slate-500">
          Full view &amp; edit access
        </span>
      </div>

      {canEdit ? (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <label htmlFor="detail-task-share-member" className="sr-only">
            Share Task with Company Member
          </label>
          <select
            id="detail-task-share-member"
            value={selectedMemberId}
            onChange={(e) => setSelectedMemberId(e.target.value)}
            disabled={sharing || shareableMembers.length === 0}
            className="min-h-11 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 shadow-xs focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50 disabled:text-slate-500 sm:text-sm"
          >
            <option value="">
              {shareableMembers.length === 0
                ? "Shared with all eligible Members"
                : "Select a Member to share with..."}
            </option>
            {shareableMembers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.role})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void handleAddShare()}
            disabled={sharing || !selectedMemberId}
            className="min-h-11 shrink-0 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {sharing ? "Sharing..." : "Share"}
          </button>
        </div>
      ) : null}

      <div aria-live="polite" className="mt-2">
        {error ? (
          <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        ) : null}
      </div>

      <div className="mt-3">
        {loading ? (
          <p className="text-sm text-slate-500">Loading Task Shares...</p>
        ) : shares.length === 0 ? (
          <p className="text-sm text-slate-500">
            Not shared with any other Members.
          </p>
        ) : (
          <ul className="space-y-2">
            {shares.map((share) => {
              const isRevoking = revokingShareId === share.id;
              return (
                <li
                  key={share.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {share.sharedWith.name}{" "}
                      <span className="font-normal capitalize text-slate-500">
                        ({share.sharedWith.role})
                      </span>
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      Shared by {share.sharedBy.name}
                    </p>
                  </div>
                  {canEdit ? (
                    <button
                      type="button"
                      onClick={() => void handleRevokeShare(share)}
                      disabled={isRevoking}
                      className="min-h-9 shrink-0 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-red-300 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                    >
                      {isRevoking ? "Revoking..." : "Revoke"}
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
