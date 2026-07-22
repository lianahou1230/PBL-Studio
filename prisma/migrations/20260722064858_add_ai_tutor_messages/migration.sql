-- CreateTable
CREATE TABLE "AITutorMessage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "roleKey" TEXT NOT NULL DEFAULT 'pm',
    "msgRole" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AITutorMessage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "AITutorMessage_userId_projectId_stageId_roleKey_idx" ON "AITutorMessage"("userId", "projectId", "stageId", "roleKey");

-- CreateIndex
CREATE INDEX "AITutorMessage_createdAt_idx" ON "AITutorMessage"("createdAt");
