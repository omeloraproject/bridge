/** The due date is a whole day, so an activity stays open until that day has ended everywhere (UTC-12). The public board uses the same rule. */
export function isPastDue(endDate: unknown, now = Date.now()): boolean {
  const day = typeof endDate === "string" ? endDate.slice(0, 10) : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  return day < new Date(now - 12 * 3600_000).toISOString().slice(0, 10);
}
