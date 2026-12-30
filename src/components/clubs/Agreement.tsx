import { Choice, ChoiceGroup } from "@omelora/sunrise";

/** How a shared event works, agreed to up front, and then where the club is with its school. Joining from inside Bridge asks the same. */
export function Agreement() {
  return <>
    <ChoiceGroup legend="Online preorders" hint="All purchases must be made in advance through your club's personalized Omelora fundraising link. We handle payment processing directly, so your club never needs to collect or transfer funds. Cash and checks are not accepted.">
      <Choice multiple name="agreeOnline" value="yes" required>I understand and agree that all purchases must be made online through Omelora.</Choice>
    </ChoiceGroup>
    <ChoiceGroup legend="Does your club have approval to participate in this fundraiser?" hint="You can register now and confirm approval before your fundraising link is activated.">
      <Choice name="schoolApproval" value="yes" required>Yes, we&apos;re approved.</Choice>
      <Choice name="schoolApproval" value="asking">We&apos;re currently seeking approval.</Choice>
      <Choice name="schoolApproval" value="not-asked">We haven&apos;t asked our advisor yet.</Choice>
    </ChoiceGroup>
  </>;
}
