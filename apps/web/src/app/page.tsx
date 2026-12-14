import { redirect } from "next/navigation";
import { getSessionMember } from "@/lib/server-auth";
import { LogoutButton } from "@/components/logout-button";

export default async function HomePage() {
  const member = await getSessionMember();
  if (!member) {
    redirect("/login");
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
            {member.companyName}
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">
            Welcome, {member.name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Signed in as <span className="font-medium">@{member.username}</span>{" "}
            · Role:{" "}
            <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium capitalize text-slate-800">
              {member.role}
            </span>
          </p>
        </div>
        <LogoutButton />
      </header>
    </main>
  );
}
