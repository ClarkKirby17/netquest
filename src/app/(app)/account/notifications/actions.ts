"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db, notifications } from "@/db";

async function me() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  return Number(session.user.id);
}

const refresh = () => revalidatePath("/", "layout"); // the bell's count lives in every layout

/** Open one: mark it read, then go where it points (only inside this site). */
export async function openNotification(formData: FormData) {
  const userId = await me();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  const [n] = await db
    .update(notifications)
    .set({ isRead: true })
    .where(and(eq(notifications.id, id), eq(notifications.userId, userId)))
    .returning({ link: notifications.link });
  refresh();
  const link = n?.link ?? "";
  if (link.startsWith("/") && !link.startsWith("//")) redirect(link);
}

export async function markRead(formData: FormData) {
  const userId = await me();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  await db
    .update(notifications)
    .set({ isRead: true })
    .where(and(eq(notifications.id, id), eq(notifications.userId, userId)));
  refresh();
}

export async function markAllRead() {
  const userId = await me();
  await db
    .update(notifications)
    .set({ isRead: true })
    .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)));
  refresh();
}

/** Clear out what's been read. Unread ones are never deleted from here. */
export async function clearRead() {
  const userId = await me();
  await db
    .delete(notifications)
    .where(and(eq(notifications.userId, userId), eq(notifications.isRead, true)));
  refresh();
}
