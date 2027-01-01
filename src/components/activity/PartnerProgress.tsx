"use client";

import { useEffect, useState } from "react";
import { Badge, Button, Select, SectionCard, SectionLabel } from "@omelora/sunrise";
import type { ClaimedActivity } from "@/lib/airtable";
import { applicationUrl, isPartnerProgress, PARTNER_PROGRESS, type PartnerProgress } from "@/lib/partnerProgress";
import { typography, textColor } from "@/styles/typography";

export function PartnerProgressPanel({
  claim,
  onUpdated,
}: {
  claim: ClaimedActivity;
  onUpdated: (fields: Record<string, string>) => void;
}) {
  const saved = claim.fields["Partner Progress"];
  const current = isPartnerProgress(saved) ? saved : "Registered";
  const [selected, setSelected] = useState<PartnerProgress>(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => setSelected(current), [current]);

  const url = applicationUrl(claim.activity?.fields["Application URL"]);

  async function save() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/person-activities/${encodeURIComponent(claim.id)}/progress`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ progress: selected }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "We couldn't save your progress. Please try again.");
      onUpdated(result.fields);
    } catch (error) {
      setError(error instanceof Error ? error.message : "We couldn't save your progress. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <SectionCard>
    <div className="space-y-4">
      <SectionLabel>Partnership progress</SectionLabel>
      <Badge>{current}</Badge>
      {claim.fields["Application Submitted Date"] && <p className={typography.metadata}>
        Application reported: {claim.fields["Application Submitted Date"]}
      </p>}
      {claim.fields["Acceptance Date"] && <p className={typography.metadata}>
        Acceptance reported: {claim.fields["Acceptance Date"]}
      </p>}
      <p className={`${typography.bodySmall} ${textColor.secondary}`}>
        Apply directly with our partner and update your progress here. Service hours are reviewed separately.
      </p>
      {url && <a href={url} target="_blank" rel="noopener noreferrer"
        className={`inline-flex h-10 items-center rounded-md px-4 ${typography.button} ${typography.buttonPrimary}`}>
        Open application
      </a>}
      {!claim.isLegacySignUp && claim.status !== "Cancelled" && <>
        <Select label="Your progress" id="partner-progress"
          value={selected}
          disabled={busy}
          onChange={event => {
            if (isPartnerProgress(event.target.value)) setSelected(event.target.value);
          }}>
          {PARTNER_PROGRESS.map(status => <option key={status} value={status}>{status}</option>)}
        </Select>
        <Button disabled={busy || selected === current} onClick={save}>
          {busy ? "Saving..." : "Update progress"}
        </Button>
      </>}
      {error && <p role="alert" className={typography.bodySmall}>{error}</p>}
    </div>
  </SectionCard>;
}
