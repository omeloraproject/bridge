-- CreateTable
CREATE TABLE "MarketingPost" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "template" TEXT,
    "design" JSONB,
    "format" TEXT NOT NULL DEFAULT 'portrait',
    "caption" TEXT NOT NULL DEFAULT '',
    "altText" TEXT NOT NULL DEFAULT '',
    "coverAssetId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "plannedOn" TEXT,
    "plannedTime" TEXT,
    "url" TEXT,
    "sourceKind" TEXT,
    "sourceId" TEXT,
    "driveFileId" TEXT,
    "driveUrl" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdBy" TEXT NOT NULL,
    "updatedBy" TEXT NOT NULL,
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingPost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingPreview" (
    "postId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "data" BYTEA NOT NULL,

    CONSTRAINT "MarketingPreview_pkey" PRIMARY KEY ("postId")
);

-- CreateTable
CREATE TABLE "MarketingAsset" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "cutout" BOOLEAN NOT NULL DEFAULT false,
    "tone" TEXT,
    "source" TEXT NOT NULL DEFAULT '',
    "showsMinors" BOOLEAN NOT NULL DEFAULT false,
    "permission" TEXT NOT NULL DEFAULT 'asking',
    "permissionNote" TEXT NOT NULL DEFAULT '',
    "permissionBy" TEXT,
    "permissionAt" TIMESTAMP(3),
    "uploadedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingFile" (
    "assetId" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "thumb" BYTEA NOT NULL,

    CONSTRAINT "MarketingFile_pkey" PRIMARY KEY ("assetId")
);

-- CreateIndex
CREATE INDEX "MarketingPost_status_idx" ON "MarketingPost"("status");

-- CreateIndex
CREATE INDEX "MarketingPost_plannedOn_idx" ON "MarketingPost"("plannedOn");

-- CreateIndex
CREATE INDEX "MarketingAsset_kind_idx" ON "MarketingAsset"("kind");

-- AddForeignKey
ALTER TABLE "MarketingPreview" ADD CONSTRAINT "MarketingPreview_postId_fkey" FOREIGN KEY ("postId") REFERENCES "MarketingPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingFile" ADD CONSTRAINT "MarketingFile_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "MarketingAsset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

