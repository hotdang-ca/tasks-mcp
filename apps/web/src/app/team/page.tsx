import { redirect } from "next/navigation";
import { getCoreContext } from "@/lib/core";
import { getSessionMember } from "@/lib/server-auth";
import { TeamDirectory } from "@/components/team-directory";

export default async function TeamPage() {
  const member = await getSessionMember();
  if (!member) {
    redirect("/login");
  }

  const ctx = getCoreContext();
  const initialMembers = ctx.members.listMembers(member);

  return <TeamDirectory member={member} initialMembers={initialMembers} />;
}
