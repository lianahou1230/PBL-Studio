-- CreateTable
CREATE TABLE "AIGroupSummary" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "groupId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "usage" JSONB,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE INDEX "AIGroupSummary_groupId_createdAt_idx" ON "AIGroupSummary"("groupId", "createdAt");
