import "server-only";
import { notFound } from "next/navigation";
import { requireClub, requireClubEditor } from "@/lib/clubs/access";
import { getFundraiser } from "@/lib/clubs/fundraisers";
import { ClubError } from "@/lib/clubs/registration";

/** A fundraiser and the club it belongs to. One club can't open another's by guessing its address. */
export async function loadFundraiser(params: Promise<{ team: string; id: string }>) {
  const { team, id } = await params;
  const [me, f] = await Promise.all([requireClub(team), getFundraiser(id)]);
  if (!f || f.teamId !== team) notFound();
  return { me, f, base: `/clubs/${team}/fundraisers/${id}` };
}
/** The same for anything that saves. */
export async function editable(team: string, id: string) {
  const me = await requireClubEditor(team);
  const f = await getFundraiser(id);
  if (!f || f.teamId !== team) throw new ClubError("This fundraiser is no longer available.");
  return { me, f, by: me.as === "staff" ? "staff" as const : "leader" as const };
}
