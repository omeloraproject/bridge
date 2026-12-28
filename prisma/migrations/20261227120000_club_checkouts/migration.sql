-- CreateTable
CREATE TABLE "ClubCheckout" (
    "id" TEXT NOT NULL,
    "fundraiserId" TEXT NOT NULL,
    "lines" JSONB NOT NULL,
    "sessionId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClubCheckout_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ClubCheckout_sessionId_key" ON "ClubCheckout"("sessionId");

-- CreateIndex
CREATE INDEX "ClubCheckout_fundraiserId_expiresAt_idx" ON "ClubCheckout"("fundraiserId", "expiresAt");

-- AddForeignKey
ALTER TABLE "ClubCheckout" ADD CONSTRAINT "ClubCheckout_fundraiserId_fkey" FOREIGN KEY ("fundraiserId") REFERENCES "ClubFundraiser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

