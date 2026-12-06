import { redirect } from "next/navigation";
import { auth } from "@/auth";

export const metadata = { title: "NetQuest · Game" };

/* Game pages live outside the (app) group on purpose: no sidebar, no
   top bar, the whole viewport for the game. Signed-in users only;
   each page checks the role and the assessment itself. */
export default async function GamesLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  return (
    <div className="fixed inset-0 overflow-hidden overscroll-none bg-[var(--color-void)] text-[var(--color-text)]">
      {children}
    </div>
  );
}
