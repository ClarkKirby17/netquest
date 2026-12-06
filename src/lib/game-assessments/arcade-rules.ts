/* Pure arcade rules (no database), so they can be unit-tested. */

/** The school's time zone decides when "today" starts. */
const TZ = process.env.APP_TIMEZONE || "Asia/Manila";

/** The instant today's date began in TZ. */
export function appDayStart(now = new Date(), tz = TZ): Date {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  /* The wall-clock time in TZ, read as if it were UTC, minus the real UTC
     instant, is TZ's offset right now. */
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  const offset = asUtc - Math.floor(now.getTime() / 1000) * 1000;
  return new Date(Date.UTC(get("year"), get("month") - 1, get("day")) - offset);
}

/** Leaderboard points for a run: scaled by score, whole points. */
export const pointsForRun = (pointsPerRun: number, percent: number) =>
  Math.max(0, Math.round((pointsPerRun * Math.max(0, Math.min(100, percent))) / 100));

