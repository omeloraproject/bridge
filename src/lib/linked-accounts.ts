/**
 * Two accounts of the same person, so a director can open their own volunteer account without signing out.
 * VIEW_AS_VOLUNTEER="director@example.org=volunteer@example.org", with commas between pairs. It's a setting and not
 * something people can ask for, so nobody can open an account that isn't theirs. It only works in that direction.
 */
export function volunteerAccountOf(email: string | null | undefined) {
  const own = email?.trim().toLowerCase();
  if (!own) return null;
  const pair = (process.env.VIEW_AS_VOLUNTEER || "").split(",").map((p) => p.split("=").map((s) => s.trim().toLowerCase())).find(([from, to]) => from === own && !!to && to !== own);
  return pair?.[1] ?? null;
}
