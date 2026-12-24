-- Undo 20261224000000_clubs. Run by hand, only after exporting these tables: it deletes every Phase 2
-- registration, fundraiser and payment record. Airtable and Givebutter are not touched.
-- To switch the feature off without losing anything, unset CLUBS_ENABLED instead.
BEGIN;
DROP TABLE IF EXISTS "ClubOrderLine", "ClubRefund", "ClubPayment", "ClubCost", "ClubFundraiserCover",
  "ClubFundraiserItem", "ClubFundraiser", "ClubInvite", "ClubProfile", "ClubRegistration", "ClubCatalogSetting",
  "ClubEvent";
-- Left in place on purpose: "FundraiseRegistrationLock" and "FundraisePendingRegistration".
DELETE FROM "_prisma_migrations" WHERE migration_name = '20261224000000_clubs';
COMMIT;
