-- What the button on a sale's page says, like "Order cookies". Empty means the usual words.
ALTER TABLE "ClubFundraiser" ADD COLUMN IF NOT EXISTS "buttonText" TEXT;
