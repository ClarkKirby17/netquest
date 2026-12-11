/* Dates as people in the class read them: Manila time, e.g.
   "Dec 12, 2026, 6:30 AM". Server code runs in UTC, so the zone is fixed. */
export function stamp(d: Date) {
  return d.toLocaleString("en-US", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
