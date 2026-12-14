"use client";

import { useState, type FormEvent } from "react";
import type { AuthenticatedMember } from "@tasks-mcp/core";
import { AppNav } from "./app-nav";
import { ModalDialog } from "./modal-dialog";

interface AccountSettingsProps {
  member: AuthenticatedMember;
  initialApiKey: string;
  mcpHttpUrl?: string;
}

export function AccountSettings({
  member,
  initialApiKey,
  mcpHttpUrl = "http://localhost:3001/mcp",
}: AccountSettingsProps) {
  // Password change state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSubmitting, setPasswordSubmitting] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  // API key state
  const [apiKey, setApiKey] = useState(initialApiKey);
  const [showKey, setShowKey] = useState(false);
  const [rotateConfirmOpen, setRotateConfirmOpen] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [keySuccess, setKeySuccess] = useState<string | null>(null);

  // Copy states
  const [copiedTarget, setCopiedTarget] = useState<
    "key" | "stdio" | "http" | null
  >(null);

  const stdioSnippet = JSON.stringify(
    {
      mcpServers: {
        "tasks-mcp": {
          command: "npx",
          args: ["tsx", "apps/mcp/src/stdio.ts"],
          env: {
            TASKS_API_KEY: apiKey,
          },
        },
      },
    },
    null,
    2,
  );

  const httpSnippet = JSON.stringify(
    {
      mcpServers: {
        "tasks-mcp": {
          url: mcpHttpUrl,
          headers: {
            Authorization: `Bearer ${apiKey}`,
          },
        },
      },
    },
    null,
    2,
  );

  const maskedKey =
    apiKey.length > 10
      ? `${apiKey.slice(0, 9)}${"•".repeat(Math.max(12, apiKey.length - 13))}${apiKey.slice(-4)}`
      : "•".repeat(16);

  async function handleCopy(text: string, target: "key" | "stdio" | "http") {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      window.setTimeout(() => {
        setCopiedTarget((prev) => (prev === target ? null : prev));
      }, 2000);
    } catch {
      setCopiedTarget(null);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (newPassword !== confirmPassword) {
      setPasswordError("New password and confirmation do not match.");
      return;
    }

    setPasswordSubmitting(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setPasswordError(body.error ?? "Unable to update password");
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSuccess("Your password has been updated.");
    } catch {
      setPasswordError("Network error while updating password");
    } finally {
      setPasswordSubmitting(false);
    }
  }

  async function handleRotateApiKey() {
    setRotating(true);
    setKeyError(null);
    setKeySuccess(null);

    try {
      const res = await fetch("/api/auth/rotate-api-key", {
        method: "POST",
      });
      const body = (await res.json().catch(() => ({}))) as {
        apiKey?: string;
        error?: string;
      };
      if (!res.ok || !body.apiKey) {
        setKeyError(body.error ?? "Unable to rotate API key");
        return;
      }

      setApiKey(body.apiKey);
      setShowKey(true);
      setRotateConfirmOpen(false);
      setKeySuccess(
        "Your MCP API key has been rotated. Update your MCP clients with the new key below.",
      );
    } catch {
      setKeyError("Network error while rotating API key");
    } finally {
      setRotating(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        <AppNav member={member} />

        <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
            {member.companyName}
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">
            Account Settings
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Signed in as{" "}
            <span className="font-medium text-slate-800">{member.name}</span>{" "}
            <span className="text-slate-400">(@{member.username})</span> ·{" "}
            <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium capitalize text-slate-800">
              {member.role}
            </span>
          </p>
        </header>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Change Password Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <h2
              id="change-password-heading"
              className="text-lg font-semibold text-slate-900"
            >
              Change Password
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Verify your current password to set a new one.
            </p>

            <form
              aria-labelledby="change-password-heading"
              onSubmit={handleChangePassword}
              className="mt-5 flex flex-col gap-4"
            >
              {passwordError ? (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
                >
                  {passwordError}
                </div>
              ) : null}

              {passwordSuccess ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
                >
                  {passwordSuccess}
                </div>
              ) : null}

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="current-password"
                  className="text-sm font-medium text-slate-700"
                >
                  Current Password <span aria-hidden="true">*</span>
                </label>
                <input
                  id="current-password"
                  name="currentPassword"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="min-h-11 rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="new-password"
                  className="text-sm font-medium text-slate-700"
                >
                  New Password <span aria-hidden="true">*</span>
                </label>
                <input
                  id="new-password"
                  name="newPassword"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  aria-describedby="new-password-help"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="min-h-11 rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900"
                />
                <span
                  id="new-password-help"
                  className="text-xs text-slate-500"
                >
                  At least 8 characters.
                </span>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="confirm-password"
                  className="text-sm font-medium text-slate-700"
                >
                  Confirm New Password <span aria-hidden="true">*</span>
                </label>
                <input
                  id="confirm-password"
                  name="confirmPassword"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="min-h-11 rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900"
                />
              </div>

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={passwordSubmitting}
                  className="min-h-11 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-500 disabled:opacity-50"
                >
                  {passwordSubmitting ? "Updating..." : "Update Password"}
                </button>
              </div>
            </form>
          </section>

          {/* MCP API Key Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <h2 className="text-lg font-semibold text-slate-900">
              MCP API Key
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Use this personal API key to authenticate MCP clients and bearer
              API requests with your exact Role and Task Share permissions.
            </p>

            {keyError ? (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
              >
                {keyError}
              </div>
            ) : null}

            {keySuccess ? (
              <div
                role="status"
                aria-live="polite"
                className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
              >
                {keySuccess}
              </div>
            ) : null}

            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs break-all text-slate-900">
              {showKey ? apiKey : maskedKey}
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={showKey}
                onClick={() => setShowKey((prev) => !prev)}
                className="min-h-11 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                {showKey ? "Hide Key" : "Reveal Key"}
              </button>
              <button
                type="button"
                onClick={() => void handleCopy(apiKey, "key")}
                className="min-h-11 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                {copiedTarget === "key" ? "Copied!" : "Copy Key"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setKeyError(null);
                  setRotateConfirmOpen(true);
                }}
                className="min-h-11 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-sm font-medium text-amber-900 hover:bg-amber-100"
              >
                Rotate API Key
              </button>
            </div>
          </section>
        </div>

        {/* MCP Client Configuration Snippets */}
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <h2 className="text-lg font-semibold text-slate-900">
            MCP Client Configuration
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Copy a ready-to-use configuration snippet for local (
            <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">
              stdio
            </code>
            ) or remote (Streamable HTTP) MCP clients. Snippets automatically
            reflect your current API key.
          </p>

          <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-800">
                  Local MCP Client (stdio)
                </h3>
                <button
                  type="button"
                  onClick={() => void handleCopy(stdioSnippet, "stdio")}
                  className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {copiedTarget === "stdio" ? "Copied!" : "Copy stdio JSON"}
                </button>
              </div>
              <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-900 p-4 font-mono text-xs text-slate-100">
                <code>{stdioSnippet}</code>
              </pre>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-800">
                  Remote MCP Client (Streamable HTTP)
                </h3>
                <button
                  type="button"
                  onClick={() => void handleCopy(httpSnippet, "http")}
                  className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {copiedTarget === "http" ? "Copied!" : "Copy HTTP JSON"}
                </button>
              </div>
              <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-900 p-4 font-mono text-xs text-slate-100">
                <code>{httpSnippet}</code>
              </pre>
            </div>
          </div>
        </section>

        {/* Rotate Key Confirmation Modal */}
        <ModalDialog
          open={rotateConfirmOpen}
          onClose={() => setRotateConfirmOpen(false)}
          titleId="rotate-own-key-title"
        >
          <div className="flex flex-col gap-4 p-6">
            <h2
              id="rotate-own-key-title"
              className="text-lg font-semibold text-slate-900"
            >
              Rotate MCP API Key
            </h2>
            <p className="text-sm text-slate-600">
              Rotating your API key immediately invalidates your current key.
              Any connected MCP clients will need to be updated with the new
              key.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRotateConfirmOpen(false)}
                className="min-h-11 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={rotating}
                onClick={() => void handleRotateApiKey()}
                className="min-h-11 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
              >
                {rotating ? "Rotating..." : "Rotate Key"}
              </button>
            </div>
          </div>
        </ModalDialog>
      </main>
    </div>
  );
}
