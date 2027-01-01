import { BRAND, Choice, ChoiceGroup } from "@omelora/sunrise";

/** How a shared event works, agreed to up front. The sign-up form and the event's page inside Bridge ask the same two questions. */
export const ONLINE = {
  label: "Online preorders",
  hint: `All purchases must be made in advance through your club's personalized ${BRAND.name} fundraising link. We handle payment processing directly, so your club never needs to collect or transfer funds. Cash and checks are not accepted.`,
  agree: `I understand and agree that all purchases must be made online through ${BRAND.name}.`,
};
export const APPROVAL = {
  label: "Does your club have approval to participate in this fundraiser?",
  hint: "You can register now and confirm approval before your fundraising link is activated.",
  options: [{ value: "yes", label: "Yes, we're approved." }, { value: "asking", label: "We're currently seeking approval." }, { value: "not-asked", label: "We haven't asked our advisor yet." }],
};

export function Agreement() {
  return <>
    <ChoiceGroup legend={ONLINE.label} hint={ONLINE.hint}><Choice multiple name="agreeOnline" value="yes" required>{ONLINE.agree}</Choice></ChoiceGroup>
    <ChoiceGroup legend={APPROVAL.label} hint={APPROVAL.hint}>{APPROVAL.options.map((o) => <Choice key={o.value} name="schoolApproval" value={o.value} required>{o.label}</Choice>)}</ChoiceGroup>
  </>;
}
