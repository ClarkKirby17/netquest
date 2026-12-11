import { randomInt } from "node:crypto";
import { z } from "zod";

/* ══════════════════════════════════════════════════════════════
   MANUAL ENROLLMENT: reading the pasted class list

   One student per line, as "Full name, email" (or "email, name", or two
   columns pasted from a spreadsheet). Pure: no database, so it's tested
   on its own.
   ══════════════════════════════════════════════════════════════ */

export const MAX_ROWS = 100;

export type RosterRow = {
  line: number;
  name: string;
  email: string;
  error?: string;
};

const emailSchema = z.string().trim().toLowerCase().email().max(190);

function split(raw: string): string[] {
  if (raw.includes("\t")) return raw.split("\t");
  if (raw.includes(";")) return raw.split(";");
  return raw.split(",");
}

/** Read the pasted list. Blank lines and a header row are skipped. */
export function parseRoster(text: string): RosterRow[] {
  const out: RosterRow[] = [];
  const seen = new Map<string, number>();
  const lines = text.replace(/\r/g, "").split("\n");

  lines.forEach((raw, i) => {
    const line = i + 1;
    if (!raw.trim()) return;
    const parts = split(raw).map((p) => p.trim()).filter(Boolean);
    /* A header row copied from a spreadsheet. */
    if (out.length === 0 && parts.every((p) => /^(full ?name|name|student|e-?mail( address)?)$/i.test(p))) return;

    const emailAt = parts.findIndex((p) => p.includes("@"));
    if (emailAt < 0) {
      out.push({ line, name: parts.join(" "), email: "", error: "No email address on this line." });
      return;
    }
    const email = parts[emailAt].toLowerCase();
    /* "Dela Cruz, Juan, juan@x.com" keeps its comma: everything that
       isn't the email is the name, in the order it was typed. */
    const name = parts.filter((_, j) => j !== emailAt).join(", ").replace(/\s+/g, " ").trim();

    let error: string | undefined;
    if (!emailSchema.safeParse(email).success) error = "That email address isn't valid.";
    else if (name.length < 2) error = "Add the student's full name.";
    else if (name.length > 150) error = "That name is too long (150 characters at most).";
    else if (seen.has(email)) error = `Same email as line ${seen.get(email)}.`;
    if (!error) seen.set(email, line);
    out.push({ line, name, email, ...(error ? { error } : {}) });
  });

  return out;
}

/* No 0/O or 1/l/I, so it can be read out loud or copied by hand. */
const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** A temporary password the student changes after signing in. */
export function tempPassword(length = 10) {
  let s = "";
  for (let i = 0; i < length; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s;
}
