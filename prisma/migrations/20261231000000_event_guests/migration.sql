CREATE TABLE "ClubSignup" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "fundraiserId" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ClubSignup_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ClubSignup_token_key" ON "ClubSignup"("token");
CREATE INDEX "ClubSignup_fundraiserId_idx" ON "ClubSignup"("fundraiserId");
ALTER TABLE "ClubSignup" ADD CONSTRAINT "ClubSignup_fundraiserId_fkey" FOREIGN KEY ("fundraiserId") REFERENCES "ClubFundraiser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "ClubGuest" (
    "id" TEXT NOT NULL,
    "signupId" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "grade" TEXT,
    "member" BOOLEAN,
    "withMember" TEXT,
    "minor" BOOLEAN,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "formSignedAt" TIMESTAMP(3),
    "formSignedBy" TEXT,
    "arrivedAt" TIMESTAMP(3),
    "arrivedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ClubGuest_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ClubGuest_signupId_idx" ON "ClubGuest"("signupId");
ALTER TABLE "ClubGuest" ADD CONSTRAINT "ClubGuest_signupId_fkey" FOREIGN KEY ("signupId") REFERENCES "ClubSignup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ClubPayment" ADD COLUMN "signupId" TEXT;
CREATE INDEX "ClubPayment_signupId_idx" ON "ClubPayment"("signupId");
ALTER TABLE "ClubPayment" ADD CONSTRAINT "ClubPayment_signupId_fkey" FOREIGN KEY ("signupId") REFERENCES "ClubSignup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "SharedEvent" ADD COLUMN "waiverGroup" TEXT;
