import { redirect } from "next/navigation";
import { getCoreContext } from "@/lib/core";
import { getSessionMember } from "@/lib/server-auth";
import { AccountSettings } from "@/components/account-settings";

export default async function SettingsPage() {
  const member = await getSessionMember();
  if (!member) {
    redirect("/login");
  }

  const ctx = getCoreContext();
  const initialApiKey = ctx.auth.getOwnApiKey(member);

  return <AccountSettings member={member} initialApiKey={initialApiKey} />;
}
