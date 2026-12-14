import { redirect } from "next/navigation";
import { getSessionMember } from "@/lib/server-auth";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  const member = await getSessionMember();
  if (member) {
    redirect("/");
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Tasks MCP
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Sign in with your Member credentials to access your Company dashboard.
          </p>
        </div>
        <LoginForm />
      </section>
    </main>
  );
}
