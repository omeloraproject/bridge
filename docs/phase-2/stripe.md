# Tickets and orders on Stripe

Buyers pick items on the public page, and Stripe opens on that exact total. The code on a computer screen opens the same
order on a phone. Donations stay on Givebutter, which can fill in an amount but not items.

**Off until you turn it on.** Without the settings below, everything works the way it did, on Givebutter.

**Decided December 30, 2026: Givebutter for everything.** Stripe stays off as the backup. Bridge makes each Givebutter page, with
the title "Club: Fundraiser", the club's description and the club's own button words (18 letters at most).

Deploy Bridge before Fundraise. Bridge's build adds the `buttonText` column that Fundraise reads.

## How it works

1. `/give/<page>/pay?i=1.2` means two of the first item. Prices always come from our database, never from the link.
2. We set the items aside for 36 minutes (`ClubCheckout`), then open a Stripe checkout that closes after 31. Two people
   can't both buy the last ticket. Going back and changing an order frees the first one.
3. Stripe's signed message saves the order, and so does the thank-you page, in case the message is slow. The payment's
   own ID keeps it to one. Amounts are read back from Stripe, not taken from the message.
4. Refunds are made in Stripe and show up in Bridge and Airtable by themselves. So does each payout to the bank.

In Airtable, Stripe orders have Source "Stripe". Their ID goes in "Givebutter Transaction ID" and starts with `pi_`.

## Try it with nothing real

- Pretend Stripe: start each app with `STRIPE=1`, like `STRIPE=1 node sandbox/run.mjs fundraise`.
- Stripe's own test mode: put a test key in `.env.stripe`, then use `STRIPE=test`. Pay with card 4242 4242 4242 4242, any
  future date and any three digits. Live keys are refused.

A test key does nothing on the live site, so pretend payments can't show up there as real money.

## Turning it on

| Step | What | Settings | Way back |
| --- | --- | --- | --- |
| 1 | Deploy Bridge. Its build adds one table, `ClubCheckout`. No existing table changes. | None yet | The empty table can stay. |
| 2 | Deploy Fundraise. | None yet | Redeploy the last version. |
| 3 | In Stripe, add a webhook to `https://fundraise.omelora.org/api/stripe/webhook` for `checkout.session.completed`, `refund.created`, `refund.updated`, `payout.paid` and `payout.reconciliation_completed`. | Fundraise: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Remove `STRIPE_SECRET_KEY`. Pages go back to Givebutter if they have a form there. |
| 4 | Let Bridge publish without a Givebutter form. | Bridge: `STRIPE_CHECKOUT=1` | Unset it. Do this before step 3's way back. |
| 5 | Buy a $1 item with a real card, then refund it. Check Bridge shows it once, then as refunded. | | Cancel that fundraiser. |

A restricted key is enough. It needs write access to Checkout Sessions, and read access to PaymentIntents, Charges and Refunds, Payouts,
and Balance.

## Good to know

- People pay by card, Apple Pay or Google Pay. Stripe's Link is off, because it adds bank payments and Klarna loans.
- Cancelling or pausing stops new orders at once. Someone already on the payment page can still finish for up to 31 minutes,
  and their order is saved, so check for late ones before you send refunds.
- Stripe's fee isn't given back when you refund.
- Buyers get one email from team@omelora.org with their items, total and pickup details. It uses Fundraise's `RESEND_API_KEY`, which is
  already set. If the mail service is down, Stripe's message fails and is sent again, and the order is saved either way.
- Leave Stripe's own "Successful payments" emails off, or buyers get two.
