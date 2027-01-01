CREATE TABLE "StaffSetting" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT NOT NULL,

    CONSTRAINT "StaffSetting_pkey" PRIMARY KEY ("key")
);

ALTER TABLE "SharedEvent" ADD COLUMN "ticketTarget" INTEGER;
