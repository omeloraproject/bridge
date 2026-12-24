-- Undo 20261225000000_marketing. Run by hand, only after exporting these tables: it deletes every Studio
-- design, plan and uploaded photo. Nothing else in Bridge uses them.
BEGIN;
DROP TABLE IF EXISTS "MarketingPreview", "MarketingPost", "MarketingFile", "MarketingAsset";
DELETE FROM "_prisma_migrations" WHERE migration_name = '20261225000000_marketing';
COMMIT;
