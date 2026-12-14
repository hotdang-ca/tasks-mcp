import { redirect } from "next/navigation";
import { getCoreContext } from "@/lib/core";
import { getSessionMember } from "@/lib/server-auth";
import { TaskDashboard } from "@/components/task-dashboard";

export default async function HomePage() {
  const member = await getSessionMember();
  if (!member) {
    redirect("/login");
  }

  const ctx = getCoreContext();
  const initial = ctx.tasks.listTasks(member);
  const companyMembers = ctx.tasks.listCompanyMembers(member);
  const assignableMembers = ctx.tasks.listAssignableMembers(member);

  return (
    <TaskDashboard
      member={member}
      initialToday={initial.today}
      initialTasks={initial.tasks}
      companyMembers={companyMembers}
      assignableMembers={assignableMembers}
    />
  );
}
