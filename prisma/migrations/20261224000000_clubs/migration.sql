-- CreateTable
CREATE TABLE "ClubRegistration" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" TEXT NOT NULL,
    "clubName" TEXT NOT NULL,
    "schoolName" TEXT NOT NULL,
    "schoolType" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "teamId" TEXT,
    "projectId" TEXT,
    "inviteId" TEXT,
    "onlinePayments" TEXT NOT NULL,
    "inGroupChat" BOOLEAN NOT NULL DEFAULT false,
    "source" TEXT,
    "status" TEXT NOT NULL DEFAULT 'unverified',
    "recruitmentId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verifiedAt" TIMESTAMP(3),
    "decidedAt" TIMESTAMP(3),
    "decidedBy" TEXT,

    CONSTRAINT "ClubRegistration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClubProfile" (
    "teamId" TEXT NOT NULL,
    "schoolType" TEXT NOT NULL DEFAULT 'college',
    "phones" TEXT,
    "schoolPermission" TEXT,
    "audienceSize" TEXT,
    "advisorName" TEXT,
    "advisorEmail" TEXT,
    "advisorDecision" TEXT,
    "advisorApproval" TEXT,
    "advisorDecidedAt" TIMESTAMP(3),
    "advisorDecidedBy" TEXT,
    "restrictions" TEXT,
    "availability" TEXT,
    "policyVersion" TEXT,
    "policyAcceptedAt" TIMESTAMP(3),
    "policyAcceptedBy" TEXT,
    "activatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClubProfile_pkey" PRIMARY KEY ("teamId")
);

-- CreateTable
CREATE TABLE "ClubFundraiser" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "teamName" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "projectName" TEXT NOT NULL,
    "participationId" TEXT,
    "ideaKey" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "slug" TEXT,
    "eventDate" TEXT,
    "startTime" TEXT,
    "endTime" TEXT,
    "location" TEXT,
    "pickup" TEXT,
    "orderDeadline" TEXT,
    "contactName" TEXT,
    "contactEmail" TEXT,
    "cancellation" TEXT,
    "goalCents" INTEGER NOT NULL DEFAULT 0,
    "accent" TEXT NOT NULL DEFAULT 'blue',
    "reviewNote" TEXT,
    "givebutterId" TEXT,
    "givebutterCode" TEXT,
    "airtableId" TEXT,
    "publishError" TEXT,
    "publishingAt" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "submittedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "approvedBy" TEXT,
    "publishedAt" TIMESTAMP(3),
    "advisorOkAt" TIMESTAMP(3),
    "advisorOkBy" TEXT,
    "pausedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "ClubFundraiser_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClubFundraiserItem" (
    "id" TEXT NOT NULL,
    "fundraiserId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "priceCents" INTEGER NOT NULL,
    "quantity" INTEGER,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "givebutterItemId" TEXT,

    CONSTRAINT "ClubFundraiserItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClubFundraiserCover" (
    "fundraiserId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClubFundraiserCover_pkey" PRIMARY KEY ("fundraiserId")
);

-- CreateTable
CREATE TABLE "ClubPayment" (
    "id" TEXT NOT NULL,
    "fundraiserId" TEXT NOT NULL,
    "buyerName" TEXT NOT NULL,
    "buyerEmail" TEXT,
    "grossCents" INTEGER NOT NULL,
    "feeCents" INTEGER NOT NULL DEFAULT 0,
    "refundedCents" INTEGER NOT NULL DEFAULT 0,
    "method" TEXT,
    "paidAt" TIMESTAMP(3) NOT NULL,
    "payoutId" TEXT,
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClubPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClubRefund" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClubRefund_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClubOrderLine" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "itemId" TEXT,
    "name" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "totalCents" INTEGER NOT NULL,
    "fulfilledAt" TIMESTAMP(3),
    "fulfilledBy" TEXT,

    CONSTRAINT "ClubOrderLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClubCost" (
    "id" TEXT NOT NULL,
    "fundraiserId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'requested',
    "note" TEXT,
    "createdBy" TEXT NOT NULL,
    "decidedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClubCost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClubInvite" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "teamName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "replaces" TEXT,
    "invitedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),

    CONSTRAINT "ClubInvite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClubCatalogSetting" (
    "key" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "projectIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "schoolTypes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "note" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT NOT NULL,

    CONSTRAINT "ClubCatalogSetting_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "ClubEvent" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "kind" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "teamId" TEXT,
    "projectId" TEXT,
    "registrationId" TEXT,
    "fundraiserId" TEXT,

    CONSTRAINT "ClubEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FundraiseRegistrationLock" (
    "key" TEXT NOT NULL,
    "participationId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FundraiseRegistrationLock_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "FundraisePendingRegistration" (
    "id" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "destination" TEXT,

    CONSTRAINT "FundraisePendingRegistration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ClubRegistration_email_idx" ON "ClubRegistration"("email");

-- CreateIndex
CREATE INDEX "ClubRegistration_status_idx" ON "ClubRegistration"("status");

-- CreateIndex
CREATE UNIQUE INDEX "ClubFundraiser_slug_key" ON "ClubFundraiser"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "ClubFundraiser_givebutterId_key" ON "ClubFundraiser"("givebutterId");

-- CreateIndex
CREATE INDEX "ClubFundraiser_teamId_idx" ON "ClubFundraiser"("teamId");

-- CreateIndex
CREATE INDEX "ClubFundraiser_status_idx" ON "ClubFundraiser"("status");

-- CreateIndex
CREATE INDEX "ClubFundraiserItem_fundraiserId_idx" ON "ClubFundraiserItem"("fundraiserId");

-- CreateIndex
CREATE INDEX "ClubPayment_fundraiserId_idx" ON "ClubPayment"("fundraiserId");

-- CreateIndex
CREATE INDEX "ClubOrderLine_paymentId_idx" ON "ClubOrderLine"("paymentId");

-- CreateIndex
CREATE INDEX "ClubOrderLine_itemId_idx" ON "ClubOrderLine"("itemId");

-- CreateIndex
CREATE INDEX "ClubCost_fundraiserId_idx" ON "ClubCost"("fundraiserId");

-- CreateIndex
CREATE INDEX "ClubInvite_teamId_idx" ON "ClubInvite"("teamId");

-- CreateIndex
CREATE INDEX "ClubEvent_kind_at_idx" ON "ClubEvent"("kind", "at");

-- CreateIndex
CREATE INDEX "ClubEvent_fundraiserId_idx" ON "ClubEvent"("fundraiserId");

-- CreateIndex
CREATE INDEX "FundraisePendingRegistration_expiresAt_idx" ON "FundraisePendingRegistration"("expiresAt");

-- AddForeignKey
ALTER TABLE "ClubFundraiserItem" ADD CONSTRAINT "ClubFundraiserItem_fundraiserId_fkey" FOREIGN KEY ("fundraiserId") REFERENCES "ClubFundraiser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubFundraiserCover" ADD CONSTRAINT "ClubFundraiserCover_fundraiserId_fkey" FOREIGN KEY ("fundraiserId") REFERENCES "ClubFundraiser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubPayment" ADD CONSTRAINT "ClubPayment_fundraiserId_fkey" FOREIGN KEY ("fundraiserId") REFERENCES "ClubFundraiser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubRefund" ADD CONSTRAINT "ClubRefund_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "ClubPayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubOrderLine" ADD CONSTRAINT "ClubOrderLine_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "ClubPayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubOrderLine" ADD CONSTRAINT "ClubOrderLine_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "ClubFundraiserItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubCost" ADD CONSTRAINT "ClubCost_fundraiserId_fkey" FOREIGN KEY ("fundraiserId") REFERENCES "ClubFundraiser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

