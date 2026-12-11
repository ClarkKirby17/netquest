import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { unreadCount } from "@/lib/notify";
import AppShell from "@/components/app/AppShell";

export default async function InstructorLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user || session.user.role !== "instructor") redirect("/login");

  const unread = await unreadCount(Number(session.user.id));

  return (
    <AppShell
      role="instructor"
      name={session.user.name}
      email={session.user.email}
      unread={unread}
    >
      {children}
    </AppShell>
  );
}
