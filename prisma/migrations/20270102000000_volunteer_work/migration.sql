-- CreateTable
CREATE TABLE "VolunteerRegistration" (
    "email" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "ageGroup" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "state" TEXT,
    "school" TEXT,
    "activityId" TEXT,
    "personId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "VolunteerRegistration_pkey" PRIMARY KEY ("email")
);

-- CreateTable
CREATE TABLE "WorkTopic" (
    "id" TEXT NOT NULL,
    "code" TEXT,
    "activityId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "detail" TEXT NOT NULL DEFAULT '',
    "preset" JSONB NOT NULL DEFAULT '{}',
    "capacity" INTEGER NOT NULL DEFAULT 1,
    "open" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT NOT NULL,

    CONSTRAINT "WorkTopic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Work" (
    "id" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "personName" TEXT NOT NULL,
    "claimId" TEXT NOT NULL,
    "activityId" TEXT NOT NULL,
    "workflow" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "topicId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "data" JSONB NOT NULL DEFAULT '{}',
    "saves" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 0,
    "approvedVersion" INTEGER,
    "materialHash" TEXT,
    "collection" TEXT,
    "reviewerId" TEXT,
    "reviewerName" TEXT,
    "hoursId" TEXT,
    "hoursVersion" INTEGER,
    "hoursAsked" DOUBLE PRECISION,
    "submissionId" TEXT,
    "share" TEXT,
    "ageGroup" TEXT,
    "credit" TEXT,
    "guardianToken" TEXT,
    "guardianName" TEXT,
    "guardianAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "submittedAt" TIMESTAMP(3),
    "decidedAt" TIMESTAMP(3),

    CONSTRAINT "Work_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkVersion" (
    "workId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkVersion_pkey" PRIMARY KEY ("workId","version")
);

-- CreateTable
CREATE TABLE "WorkFile" (
    "id" TEXT NOT NULL,
    "workId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkEvent" (
    "id" TEXT NOT NULL,
    "workId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "kind" TEXT NOT NULL,
    "version" INTEGER,
    "actorId" TEXT,
    "actorName" TEXT NOT NULL,
    "note" TEXT,
    "internal" BOOLEAN NOT NULL DEFAULT false,
    "data" JSONB,

    CONSTRAINT "WorkEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkDelivery" (
    "id" TEXT NOT NULL,
    "workId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "organization" TEXT NOT NULL,
    "reference" TEXT,
    "url" TEXT,
    "submittedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "acceptedAt" TIMESTAMP(3),
    "declinedAt" TIMESTAMP(3),
    "resolvedAt" TIMESTAMP(3),
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT NOT NULL,

    CONSTRAINT "WorkDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DistributionBatch" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT NOT NULL,
    "exportedAt" TIMESTAMP(3),
    "uploadedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "communityAt" TIMESTAMP(3),
    "acceptedAt" TIMESTAMP(3),
    "channelUrl" TEXT,
    "note" TEXT,

    CONSTRAINT "DistributionBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DistributionItem" (
    "batchId" TEXT NOT NULL,
    "workId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "collection" TEXT,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DistributionItem_pkey" PRIMARY KEY ("batchId","workId")
);

-- CreateTable
CREATE TABLE "WorkUsage" (
    "id" TEXT NOT NULL,
    "workId" TEXT,
    "organization" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "basis" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "from" TEXT,
    "to" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT NOT NULL,

    CONSTRAINT "WorkUsage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WorkTopic_code_key" ON "WorkTopic"("code");

-- CreateIndex
CREATE INDEX "WorkTopic_activityId_open_idx" ON "WorkTopic"("activityId", "open");

-- CreateIndex
CREATE UNIQUE INDEX "Work_guardianToken_key" ON "Work"("guardianToken");

-- CreateIndex
CREATE INDEX "Work_personId_activityId_idx" ON "Work"("personId", "activityId");

-- CreateIndex
CREATE INDEX "Work_status_submittedAt_idx" ON "Work"("status", "submittedAt");

-- CreateIndex
CREATE INDEX "Work_topicId_idx" ON "Work"("topicId");

-- CreateIndex
CREATE INDEX "Work_materialHash_idx" ON "Work"("materialHash");

-- CreateIndex
CREATE INDEX "WorkFile_workId_idx" ON "WorkFile"("workId");

-- CreateIndex
CREATE INDEX "WorkFile_sha256_idx" ON "WorkFile"("sha256");

-- CreateIndex
CREATE INDEX "WorkEvent_workId_at_idx" ON "WorkEvent"("workId", "at");

-- CreateIndex
CREATE UNIQUE INDEX "WorkDelivery_workId_organization_key" ON "WorkDelivery"("workId", "organization");

-- AddForeignKey
ALTER TABLE "Work" ADD CONSTRAINT "Work_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "WorkTopic"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkVersion" ADD CONSTRAINT "WorkVersion_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkFile" ADD CONSTRAINT "WorkFile_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkEvent" ADD CONSTRAINT "WorkEvent_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkDelivery" ADD CONSTRAINT "WorkDelivery_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DistributionItem" ADD CONSTRAINT "DistributionItem_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "DistributionBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DistributionItem" ADD CONSTRAINT "DistributionItem_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkUsage" ADD CONSTRAINT "WorkUsage_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Starter assignments. Directors add and close these in Bridge, under Review Resources.
INSERT INTO "WorkTopic" ("id", "code", "activityId", "title", "detail", "preset", "capacity", "createdBy") VALUES
('topicread01', 'READ-01', 'recdXrqenIr5kmTFk', 'A child who solves a problem at the market', 'Something goes wrong at the market, and your character works out what to do.', '{"theme":"A child who solves a problem at the market","level":"First sentences","language":"English"}', 3, 'Omelora'),
('topicread02', 'READ-02', 'recdXrqenIr5kmTFk', 'Finding a missing library book', 'A library book is due back today, and it isn''t where it should be.', '{"theme":"Finding a missing library book","level":"First sentences","language":"English"}', 3, 'Omelora'),
('topicread03', 'READ-03', 'recdXrqenIr5kmTFk', 'A surprise on the walk to school', 'An ordinary walk to school turns into something worth telling the class about.', '{"theme":"A surprise on the walk to school","level":"First sentences","language":"English"}', 3, 'Omelora'),
('topickol01', 'KOL-01', 'recEtWA0cFpw853W5', 'Recognizing equivalent fractions', 'Help students see when two fractions are the same amount.', '{"topic":"Equivalent fractions","subject":"Mathematics","grade":"Grades 3 to 5","language":"English"}', 1, 'Omelora'),
('topickol02', 'KOL-02', 'recEtWA0cFpw853W5', 'Matching fractions to decimals', 'Connect common fractions, such as one half and three quarters, to their decimals.', '{"topic":"Fractions and decimals","subject":"Mathematics","grade":"Grades 3 to 5","language":"English"}', 1, 'Omelora'),
('topickol03', 'KOL-03', 'recEtWA0cFpw853W5', 'Finding a percentage of a quantity', 'Show how to find amounts such as 20% of 60, using everyday prices or groups.', '{"topic":"Percentages","subject":"Mathematics","grade":"Grades 6 to 8","language":"English"}', 1, 'Omelora'),
('topickol04', 'KOL-04', 'recEtWA0cFpw853W5', 'Finding the main idea of a paragraph', 'Use a short, original paragraph to show how details support one main idea.', '{"topic":"Main idea and details","subject":"English reading and writing","grade":"Grades 3 to 5","language":"English"}', 1, 'Omelora'),
('topickol05', 'KOL-05', 'recEtWA0cFpw853W5', 'Creating a strong password', 'Explain what makes a password hard to guess and how to remember one safely.', '{"topic":"Passwords","subject":"Digital literacy","grade":"Grades 6 to 8","language":"English"}', 1, 'Omelora'),
('topicmath01', 'MATH-01', 'recHbhzgKXDXJcXt6', 'Comparing prices with unit rates', 'Which one is the better deal, and how can you tell?', '{"topic":"Unit rates","grade":"Grades 6 to 8"}', 1, 'Omelora'),
('topicmath02', 'MATH-02', 'recHbhzgKXDXJcXt6', 'Solving two-step equations', 'Build from a balance or a story to an equation students can solve.', '{"topic":"Two-step equations","grade":"Grades 6 to 8"}', 1, 'Omelora'),
('topicmath03', 'MATH-03', 'recHbhzgKXDXJcXt6', 'Adding fractions with different denominators', 'Help students find a common denominator and understand why they need one.', '{"topic":"Adding fractions","grade":"Grades 3 to 5"}', 1, 'Omelora'),
('topiclab01', 'LAB-01', 'recYDLyiVAvbsp0jJ', 'What changes how fast a pendulum swings?', 'Uses PhET''s Pendulum Lab.', '{"sim":"https://phet.colorado.edu/en/simulations/pendulum-lab","subject":"Physics","grade":"Grades 9 to 12"}', 1, 'Omelora'),
('topiclab02', 'LAB-02', 'recYDLyiVAvbsp0jJ', 'What makes an object sink or float?', 'Uses PhET''s Density simulation.', '{"sim":"https://phet.colorado.edu/en/simulations/density","subject":"Physics","grade":"Grades 6 to 8"}', 1, 'Omelora'),
('topiccur01', 'CUR-01', 'recRC4t3n8P9C0LGU', 'Clean water and handwashing, grades 3 to 5', 'Lessons, stories or videos a teacher could use in one week.', '{"title":"Clean water and handwashing","audience":"Grades 3 to 5"}', 2, 'Omelora'),
('topiccur02', 'CUR-02', 'recRC4t3n8P9C0LGU', 'Early reading practice in English', 'Short decodable texts, letter sounds and first books for new readers.', '{"title":"Early reading practice in English","audience":"Kindergarten to grade 2"}', 2, 'Omelora');
