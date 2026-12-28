-- What a club picked while signing up, so its first page starts with an idea and a date.
ALTER TABLE "ClubRegistration" ADD COLUMN "ideaKey" TEXT;
ALTER TABLE "ClubRegistration" ADD COLUMN "plannedDate" TEXT;
