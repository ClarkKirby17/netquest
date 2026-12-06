import { describe, expect, it } from "vitest";
import { sanitizeHtml } from "@/lib/sanitize";
import { isBlobVideoUrl, parseYouTubeId, renderEmbeds } from "@/lib/embeds";
import { CHECK_PLACEHOLDER, decodeCheck, encodeCheck, type CheckSpec } from "@/lib/lesson-checks/spec";

const VIDEO = "https://abc123.public.blob.vercel-storage.com/lesson-videos/intro-x1y2.mp4";

describe("sanitizeHtml", () => {
  it("removes scripts, iframes, handlers and javascript: links", () => {
    const out = sanitizeHtml(
      `<p onclick="x()">hi</p><script>alert(1)</script><iframe src="https://evil.test"></iframe>` +
        `<a href="javascript:alert(1)">x</a><img src="x" onerror="alert(1)"><style>p{}</style>`
    );
    expect(out).not.toMatch(/script|iframe|onclick|onerror|javascript:|<style/i);
    expect(out).toContain("<p>hi</p>");
  });

  it("keeps formatting and safe links", () => {
    const out = sanitizeHtml(`<h2>T</h2><p><strong>b</strong> <a href="https://x.test">l</a></p>`);
    expect(out).toContain("<h2>T</h2>");
    expect(out).toContain('href="https://x.test"');
    expect(out).toContain('rel="noopener noreferrer"');
  });

  it("keeps valid video placeholders, drops anything else", () => {
    const out = sanitizeHtml(
      `<div data-youtube="dQw4w9WgXcQ"></div><div data-youtube="bad"></div>` +
        `<div data-video="${VIDEO}"></div><div data-video="https://evil.test/a.mp4"></div>` +
        `<div data-youtube="dQw4w9WgXcQ" onload="x"></div><div>plain</div>`
    );
    expect(out.match(/data-youtube/g)).toHaveLength(1);
    expect(out.match(/data-video/g)).toHaveLength(1);
    expect(out).not.toContain("evil");
    expect(out).not.toContain("onload");
  });

  it("an author can't forge our internal token", () => {
    const out = sanitizeHtml(`<div data-youtube="dQw4w9WgXcQ"></div>\u0000EMBED0\u0000`);
    expect(out.match(/data-youtube/g)).toHaveLength(1);
  });

  it("validates quiz placeholders and re-keys copies", () => {
    const spec: CheckSpec = { v: 1, key: "sameKey123", kind: "tf", prompt: "p", hint: "", explain: "", answer: true };
    const enc = encodeCheck(spec);
    const out = sanitizeHtml(`<div data-quiz="${enc}"></div><div data-quiz="${enc}"></div><div data-quiz="junk"></div>`);
    const keys = [...out.matchAll(CHECK_PLACEHOLDER)].map((m) => decodeCheck(m[1])!.key);
    expect(keys).toHaveLength(2);
    expect(new Set(keys).size).toBe(2);
  });
});

describe("embeds", () => {
  it("parses common YouTube links only", () => {
    for (const url of [
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30",
      "https://youtu.be/dQw4w9WgXcQ",
      "https://youtube.com/shorts/dQw4w9WgXcQ",
      "https://www.youtube.com/embed/dQw4w9WgXcQ",
      "dQw4w9WgXcQ",
    ]) expect(parseYouTubeId(url)).toBe("dQw4w9WgXcQ");
    expect(parseYouTubeId("https://evil.test/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(parseYouTubeId("https://youtube.com/watch?v=short")).toBeNull();
  });

  it("only our Blob store's MP4/WebM", () => {
    expect(isBlobVideoUrl(VIDEO)).toBe(true);
    expect(isBlobVideoUrl("http://abc.public.blob.vercel-storage.com/a.mp4")).toBe(false);
    expect(isBlobVideoUrl("https://abc.public.blob.vercel-storage.com.evil.test/a.mp4")).toBe(false);
    expect(isBlobVideoUrl("https://abc.public.blob.vercel-storage.com/a.exe")).toBe(false);
  });

  it("renders players and re-checks values", () => {
    const html = renderEmbeds(`<div data-youtube="dQw4w9WgXcQ"></div><div data-youtube="x"></div><div data-video="${VIDEO}"></div>`);
    expect(html).toContain("youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(html.match(/<iframe/g)).toHaveLength(1);
    expect(html).toContain("<video");
  });
});
