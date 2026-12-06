/* ══════════════════════════════════════════════════════════════
   LESSON VIDEOS

   Lessons never store embed code. The editor saves a placeholder:

     <div data-youtube="dQw4w9WgXcQ"></div>          a YouTube video
     <div data-video="https://…blob.vercel-storage.com/…mp4"></div>

   The sanitizer keeps only placeholders whose value passes the checks
   below, and the reader turns them into the player when the page is
   served. So even a compromised staff account can't plant an iframe
   or a video from anywhere else.

   No DOM or Node-only imports: used by the server and the editor.
   ══════════════════════════════════════════════════════════════ */

export const VIDEO_MAX_BYTES = 200 * 1024 * 1024; // 200 MB
export const VIDEO_TYPES = ["video/mp4", "video/webm"] as const;

const YT_ID = /^[A-Za-z0-9_-]{11}$/;

/** The 11-character id from any common YouTube link, or null. */
export function parseYouTubeId(input: string): string | null {
  const s = input.trim();
  if (YT_ID.test(s)) return s;
  let url: URL;
  try {
    url = new URL(s);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\.|^m\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = url.pathname.slice(1).split("/")[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com" || host === "music.youtube.com") {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else {
      const m = url.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/?#]+)/);
      id = m?.[1] ?? null;
    }
  }
  return id && YT_ID.test(id) ? id : null;
}

export function isYouTubeId(id: string) {
  return YT_ID.test(id);
}

/** Only videos uploaded to this app's Vercel Blob store. */
export function isBlobVideoUrl(url: string) {
  try {
    const u = new URL(url);
    return (
      u.protocol === "https:" &&
      /\.public\.blob\.vercel-storage\.com$/.test(u.hostname) &&
      /\.(mp4|webm)$/i.test(u.pathname)
    );
  } catch {
    return false;
  }
}

export function youtubeEmbedUrl(id: string) {
  return `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1`;
}

const escAttr = (v: string) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/**
 * Turn placeholders into players (reader side). Anything that doesn't
 * pass the checks is dropped, never passed through.
 */
export function renderEmbeds(html: string): string {
  return html
    .replace(/<div data-youtube="([^"]*)"><\/div>/g, (_m, id: string) =>
      isYouTubeId(id)
        ? `<div class="nq-embed"><iframe src="${escAttr(youtubeEmbedUrl(id))}" title="YouTube video" loading="lazy" ` +
          `allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen ` +
          `referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`
        : ""
    )
    .replace(/<div data-video="([^"]*)"><\/div>/g, (_m, raw: string) => {
      const url = raw.replace(/&amp;/g, "&");
      return isBlobVideoUrl(url)
        ? `<div class="nq-embed nq-embed-video"><video controls playsinline preload="metadata" src="${escAttr(url)}">` +
            `Your browser can't play this video.</video></div>`
        : "";
    });
}
