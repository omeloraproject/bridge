-- CreateTable
CREATE TABLE "TeamAccess" (
    "email" TEXT NOT NULL,
    "permissions" TEXT[],
    "updatedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TeamAccess_pkey" PRIMARY KEY ("email")
);
