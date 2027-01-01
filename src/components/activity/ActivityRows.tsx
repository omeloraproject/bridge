import Link from "next/link";
import { Row, Rows } from "@omelora/sunrise";
import { Facts } from "@/components/clubs/Facts";
import type { ClaimedActivity } from "@/lib/airtable";
import { isPartnership } from "@/lib/partnerProgress";

/** Someone's activities, one line each. The whole line opens it. */
export function ActivityRows({ claims }: { claims: ClaimedActivity[] }) {
  return <Rows>{claims.map((claim) => {
    const a = claim.activity, due = a?.endDate && claim.completionState !== "Completed" ? deadline(a.endDate) : null;
    const credit = a?.completionWorkflow === "Letters" ? "3 letters = 1 hour" : a?.hoursValue ? `${a.hoursValue} ${a.hoursValue === 1 ? "hour" : "hours"}` : "";
    return <Row key={claim.id} link={Link} href={`/activities/${encodeURIComponent(claim.id)}`} title={a?.name || "Activity details unavailable"}
      text={<Facts items={[stateOf(claim), a && isPartnership(a.fields) && String(claim.fields["Partner Progress"] || "Registered"), credit]} />}
      side={due ? <span className={due.late ? "font-medium text-[#8f1d1d]" : "text-muted-foreground"}>{due.late ? "Was due" : "Due"} {due.date}</span> : null} />;
  })}</Rows>;
}

function stateOf(claim: ClaimedActivity) {
  if (claim.activity?.type === "Attendance") return claim.completionState === "Completed" ? "Attendance confirmed" : claim.completionState === "Submitted" ? "Attendance pending" : "Registered";
  return claim.completionState === "Submitted" ? "Submitted for review" : claim.completionState;
}
function deadline(value: string) {
  const day = value.slice(0, 10), today = new Intl.DateTimeFormat("en-CA").format(new Date());
  return { date: new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }), late: day < today };
}
