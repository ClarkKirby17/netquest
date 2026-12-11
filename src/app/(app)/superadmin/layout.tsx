import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { unreadCount } from "@/lib/notify";
import AppShell from "@/components/app/AppShell";

export default async function SuperAdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user || session.user.role !== "superadmin") redirect("/login");

  const unread = await unreadCount(Number(session.user.id));

  return (
    <AppShell
      role="superadmin"
      name={session.user.name}
      email={session.user.email}
      unread={unread}
    >
      {children}
    </AppShell>
  );
}
