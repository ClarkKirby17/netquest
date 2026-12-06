import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { auth } from "@/auth";
import { db, auditLogs } from "@/db";
import { VIDEO_MAX_BYTES, VIDEO_TYPES } from "@/lib/embeds";

/* Lesson video uploads.

   Server functions on Vercel accept at most ~4.5 MB per request, so a
   video can't pass through the app. Instead the browser asks this route
   for a short-lived upload token and sends the file straight to Blob
   storage. The token is only issued to signed-in staff, and it pins the
   file type (MP4/WebM), the size (200 MB) and the folder. */

const STAFF = new Set(["instructor", "admin", "superadmin"]);

export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody;

  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        const session = await auth();
        const role = session?.user?.role;
        if (!session?.user || !role || !STAFF.has(role)) {
          throw new Error("Not allowed");
        }
        if (!pathname.startsWith("lesson-videos/") || !/\.(mp4|webm)$/i.test(pathname)) {
          throw new Error("Bad file name");
        }
        await db.insert(auditLogs).values({
          event: "upload.video_started",
          userId: Number(session.user.id),
          userRole: role,
          details: pathname.slice(0, 200),
        });
        return {
          allowedContentTypes: [...VIDEO_TYPES],
          maximumSizeInBytes: VIDEO_MAX_BYTES,
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({ userId: Number(session.user.id), role }),
        };
      },
      /* Vercel calls this after the upload finishes. It can't reach
         localhost, so in local development it simply never runs; the
         upload itself still works. */
      onUploadCompleted: async ({ blob, tokenPayload }) => {
        try {
          const p = JSON.parse(tokenPayload ?? "{}") as { userId?: number; role?: string };
          await db.insert(auditLogs).values({
            event: "upload.video",
            userId: p.userId ?? null,
            userRole: p.role ?? null,
            details: blob.pathname.slice(0, 200),
          });
        } catch (e) {
          console.error("Video upload log failed:", e);
        }
      },
    });
    return NextResponse.json(result);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Upload failed";
    return NextResponse.json({ error: msg }, { status: msg === "Not allowed" ? 403 : 400 });
  }
}
