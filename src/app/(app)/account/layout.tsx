import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { unreadCount } from "@/lib/notify";
import AppShell from "@/components/app/AppShell";

/* Account is shared by all four roles, so the shell takes whichever
   role the session carries. */
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const unread = await unreadCount(Number(session.user.id));

  return (
    <AppShell
      role={session.user.role}
      name={session.user.name}
      email={session.user.email}
      unread={unread}
    >
      {children}
    </AppShell>
  );
}
