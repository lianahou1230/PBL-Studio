-- CreateTable
CREATE TABLE "ThinkingRubric" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "courseId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "criteria" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "StudentThinkingAnalysis" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "rubricId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "usage" JSONB,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StudentThinkingAnalysis_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "StudentThinkingAnalysis_rubricId_fkey" FOREIGN KEY ("rubricId") REFERENCES "ThinkingRubric" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "ThinkingRubric_courseId_key" ON "ThinkingRubric"("courseId");

-- CreateIndex
CREATE INDEX "StudentThinkingAnalysis_userId_courseId_stageId_idx" ON "StudentThinkingAnalysis"("userId", "courseId", "stageId");

-- CreateIndex
CREATE INDEX "StudentThinkingAnalysis_createdAt_idx" ON "StudentThinkingAnalysis"("createdAt");
