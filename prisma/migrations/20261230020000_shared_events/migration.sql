CREATE TABLE "SharedEvent" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "buttonText" TEXT,
    "projectIds" TEXT[],
    "eventDate" TEXT NOT NULL,
    "startTime" TEXT,
    "endTime" TEXT,
    "location" TEXT,
    "ticketName" TEXT NOT NULL DEFAULT 'Ticket',
    "priceCents" INTEGER NOT NULL,
    "costCents" INTEGER NOT NULL DEFAULT 0,
    "capacity" INTEGER,
    "ticketsPerClub" INTEGER NOT NULL,
    "ticketGoal" INTEGER NOT NULL,
    "minTickets" INTEGER,
    "joinBy" TEXT NOT NULL,
    "advisorBy" TEXT NOT NULL,
    "decideBy" TEXT,
    "depositDue" TEXT,
    "waiverUrl" TEXT,
    "cancellation" TEXT NOT NULL DEFAULT '',
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SharedEvent_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SharedEvent_slug_key" ON "SharedEvent"("slug");

ALTER TABLE "ClubRegistration" ADD COLUMN "sharedEventId" TEXT,
    ADD COLUMN "advisorPlan" TEXT;
ALTER TABLE "ClubFundraiser" ADD COLUMN "sharedEventId" TEXT,
    ADD COLUMN "unitCostCents" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "advisorBy" TEXT,
    ADD COLUMN "chaperoneName" TEXT,
    ADD COLUMN "chaperonePhone" TEXT;
CREATE INDEX "ClubFundraiser_sharedEventId_idx" ON "ClubFundraiser"("sharedEventId");
ALTER TABLE "ClubFundraiser" ADD CONSTRAINT "ClubFundraiser_sharedEventId_fkey" FOREIGN KEY ("sharedEventId") REFERENCES "SharedEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
