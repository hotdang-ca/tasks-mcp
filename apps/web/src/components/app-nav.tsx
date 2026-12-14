"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { AuthenticatedMember } from "@tasks-mcp/core";
import { LogoutButton } from "./logout-button";

interface AppNavProps {
  member: AuthenticatedMember;
}

const NAV_ITEMS = [
  { href: "/", label: "Tasks" },
  { href: "/team", label: "Team" },
  { href: "/settings", label: "Settings" },
] as const;

export function AppNav({ member }: AppNavProps) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Primary"
      className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs sm:px-6"
    >
      <div className="flex flex-wrap items-center gap-2 sm:gap-4">
        <span className="text-sm font-semibold text-indigo-700">
          {member.companyName}
        </span>
        <span className="hidden text-slate-300 sm:inline" aria-hidden="true">
          |
        </span>
        <ul className="flex flex-wrap items-center gap-1">
          {NAV_ITEMS.map((item) => {
            const isCurrent = pathname === item.href;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isCurrent ? "page" : undefined}
                  className={`inline-flex min-h-10 items-center rounded-lg px-3 py-1.5 text-sm transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                    isCurrent
                      ? "bg-indigo-50 font-semibold text-indigo-800 underline decoration-2 underline-offset-4"
                      : "font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="flex items-center gap-3">
        <span className="hidden text-xs text-slate-600 md:inline">
          <span className="font-medium text-slate-800">{member.name}</span>{" "}
          <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 font-medium capitalize text-slate-700">
            {member.role}
          </span>
        </span>
        <LogoutButton />
      </div>
    </nav>
  );
}
