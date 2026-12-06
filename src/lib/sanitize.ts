/* Whitelist sanitizer for rich-text lesson content. Rich text renders
   unescaped in the student reader, so a compromised instructor account
   must not be able to plant script there. */

import { isBlobVideoUrl, isYouTubeId } from "./embeds";
import { decodeCheck, encodeCheck, newCheckKey } from "./lesson-checks/spec";

const ALLOWED_TAGS = new Set([
  "p", "br", "strong", "b", "em", "i", "s", "u", "code", "pre",
  "h2", "h3", "h4", "blockquote", "ul", "ol", "li", "a", "img", "hr",
  "table", "thead", "tbody", "tr", "th", "td", "colgroup", "col", "span",
]);

const ALLOWED_ATTRS: Record<string, Set<string>> = {
  a: new Set(["href", "target", "rel"]),
  img: new Set(["src", "alt", "width", "height"]),
  th: new Set(["colspan", "rowspan"]),
  td: new Set(["colspan", "rowspan"]),
  col: new Set(["span"]),
};

export function sanitizeHtml(input: string): string {
  // NUL marks our own tokens below, so the author's text can't contain it.
  let html = input.replace(/\u0000/g, "");

  /* Lesson videos: keep only well-formed placeholders whose value
     passes the checks in embeds.ts. They're parked as tokens so the
     tag walk below (which drops every <div>) can't touch them. */
  const embeds: string[] = [];
  html = html.replace(
    /<div\s+data-(youtube|video)\s*=\s*"([^"]*)"\s*>\s*<\/div>/gi,
    (_m, kind: string, raw: string) => {
      const value = raw.trim().replace(/&amp;/g, "&");
      const ok = kind.toLowerCase() === "youtube" ? isYouTubeId(value) : isBlobVideoUrl(value);
      if (!ok) return "";
      embeds.push(`<div data-${kind.toLowerCase()}="${value.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"></div>`);
      return `\u0000EMBED${embeds.length - 1}\u0000`;
    }
  );

  /* Lesson mini quizzes: the spec must decode and validate; it's then
     re-encoded from the parsed value, so nothing extra rides along.
     A copied quiz gets a fresh key so the two are tracked separately. */
  const seenKeys = new Set<string>();
  html = html.replace(/<div\s+data-quiz\s*=\s*"([^"]*)"\s*>\s*<\/div>/gi, (_m, enc: string) => {
    const spec = decodeCheck(enc.trim());
    if (!spec) return "";
    if (seenKeys.has(spec.key)) spec.key = newCheckKey();
    seenKeys.add(spec.key);
    embeds.push(`<div data-quiz="${encodeCheck(spec)}"></div>`);
    return `\u0000EMBED${embeds.length - 1}\u0000`;
  });

  // Remove containers wholesale.
  html = html.replace(/<(script|style|iframe|object|embed|form|link|meta)[\s\S]*?<\/\1>/gi, "");
  html = html.replace(/<(script|style|iframe|object|embed|form|link|meta)[^>]*\/?>/gi, "");

  // Walk remaining tags: drop unknown tags, scrub attributes.
  html = html.replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)((?:\s[^<>]*?)?)(\/?)>/g, (m, tag, attrs, selfClose) => {
    const t = tag.toLowerCase();
    if (!ALLOWED_TAGS.has(t)) return "";
    if (m.startsWith("</")) return `</${t}>`;

    const allowed = ALLOWED_ATTRS[t];
    let clean = "";
    if (allowed && attrs) {
      const re = /([a-zA-Z-]+)\s*=\s*("([^"]*)"|'([^']*)')/g;
      let a: RegExpExecArray | null;
      while ((a = re.exec(attrs))) {
        const name = a[1].toLowerCase();
        const value = (a[3] ?? a[4] ?? "").trim();
        if (!allowed.has(name)) continue;
        if (name === "href" || name === "src") {
          const v = value.toLowerCase().replace(/\s/g, "");
          if (v.startsWith("javascript:") || v.startsWith("data:text")) continue;
          /* An image needs an absolute http(s) URL. Anything else —
             an empty string, a relative path, a blob: URL that only
             existed in the author's browser — renders as a broken
             icon for every student, so drop the attribute and let the
             tag be discarded below. */
          if (t === "img" && !/^https?:\/\//.test(v)) continue;
        }
        clean += ` ${name}="${value.replace(/"/g, "&quot;")}"`;
      }
      if (t === "a") clean += ' rel="noopener noreferrer"';
    }
    /* An <img> with no surviving src is worse than no image. */
    if (t === "img" && !clean.includes("src=")) return "";
    return `<${t}${clean}${selfClose ? " /" : ""}>`;
  });

  html = html.replace(/\u0000EMBED(\d+)\u0000/g, (_m, i: string) => embeds[Number(i)] ?? "");
  return html.trim();
}
