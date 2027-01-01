/**
 * Who's coming to a shared event. People fill in a form, then pay, so a name only counts once its payment is in.
 * No database here, so tests can run it.
 */
export type GuestRow = { id: string; firstName: string; lastName: string; grade: string | null; member: boolean | null; withMember: string | null; minor: boolean | null; sort: number; formSignedAt: Date | null; formSignedBy: string | null; arrivedAt: Date | null };
export type SignupRow = { id: string; email: string | null; phone: string | null; createdAt: Date; guests: GuestRow[] };
export type PaymentRow = { id: string; signupId: string | null; buyerName: string; buyerEmail: string | null; grossCents: number; refundedCents: number; lines: { id: string; itemId: string | null; quantity: number; fulfilledAt: Date | null }[] };

export type Person = GuestRow & { name: string; email: string | null; phone: string | null };
/** Tickets someone paid for without saying whose they are. */
export type Unnamed = { paymentId: string; lineId: string; buyer: string; email: string | null; quantity: number; here: boolean };
export type Roster = { people: Person[]; unnamed: Unnamed[]; /** Filled in the form and never paid. */ unpaid: Person[]; refunded: { id: string; buyer: string }[] };

const same = (a: string | null) => (a ?? "").trim().toLowerCase();
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

export function roster(signups: SignupRow[], payments: PaymentRow[]): Roster {
  const out: Roster = { people: [], unnamed: [], unpaid: [], refunded: [] };
  const kept = payments.filter((p) => p.refundedCents < p.grossCents), tickets = (p: PaymentRow) => p.lines.filter((l) => l.itemId);
  const count = (list: PaymentRow[]) => list.flatMap(tickets).reduce((n, l) => n + l.quantity, 0);
  const missing = (p: PaymentRow | undefined, quantity: number) => { const line = p && tickets(p)[0]; if (p && line && quantity > 0) out.unnamed.push({ paymentId: p.id, lineId: line.id, buyer: p.buyerName, email: p.buyerEmail, quantity, here: !!line.fulfilledAt }); };

  for (const s of signups) {
    const mine = kept.filter((p) => p.signupId === s.id), paid = count(mine);
    const people = [...s.guests].sort((a, b) => a.sort - b.sort).map((g) => ({ ...g, name: `${g.firstName} ${g.lastName}`.trim(), email: s.email, phone: s.phone }));
    out.people.push(...people.slice(0, paid));
    missing(mine.at(-1), paid - people.length);
    // Someone who got their money back, or who filled the form in again, isn't still on their way to paying.
    const again = !!s.email && signups.some((o) => o !== s && same(o.email) === same(s.email) && (o.createdAt > s.createdAt || payments.some((p) => p.signupId === o.id)));
    if (paid || !(payments.some((p) => p.signupId === s.id) || again)) out.unpaid.push(...people.slice(paid));
  }
  for (const p of kept.filter((x) => !signups.some((s) => s.id === x.signupId))) missing(p, count([p]));
  out.refunded = payments.filter((p) => !kept.includes(p) && tickets(p).length).map((p) => ({ id: p.id, buyer: p.buyerName }));
  out.people.sort(byName); out.unpaid.sort(byName); out.unnamed.sort((a, b) => a.buyer.localeCompare(b.buyer));
  return out;
}

export const isHere = (g: { arrivedAt: Date | null }) => !!g.arrivedAt;
/** Everyone holding a ticket, named or not. */
export const heads = (r: Roster) => r.people.length + r.unnamed.reduce((n, u) => n + u.quantity, 0);
export const headsHere = (r: Roster) => r.people.filter(isHere).length + r.unnamed.filter((u) => u.here).reduce((n, u) => n + u.quantity, 0);
export const unsigned = (r: Roster) => r.people.filter((p) => !p.formSignedAt).length;

/** "Member", "With Jordan Lee", or "Guest". Empty when nobody said. */
export const belongs = (g: Pick<GuestRow, "member" | "withMember">) => (g.member ? "Member" : g.withMember ? `With ${g.withMember}` : g.member === false ? "Guest" : "");

/** Rows to paste into a spreadsheet. Cells never start with a sign a spreadsheet would run as a formula. */
export function sheet(rows: (Person & { club: string })[], paid: boolean, form: boolean): string {
  const cell = (v: string | null) => { const t = (v ?? "").replace(/\s+/g, " ").trim(); return /^[=+\-@]/.test(t) ? `'${t}` : t; };
  const yes = (v: boolean | null) => (v === null ? "" : v ? "Yes" : "No");
  const head = ["First name", "Last name", "Club", "Email", "Phone", "Grade", "Club member", "Coming with", "Under 18", ...(form ? ["Form signed"] : []), "Paid"];
  return [head, ...rows.map((g) => [g.firstName, g.lastName, g.club, g.email, g.phone, g.grade, yes(g.member), g.withMember, yes(g.minor), ...(form ? [yes(!!g.formSignedAt)] : []), yes(paid)])].map((r) => r.map(cell).join("\t")).join("\n");
}
