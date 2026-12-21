-- CreateEnum
CREATE TYPE "DistrictAction" AS ENUM ('CREATE', 'LINK', 'UNLINK', 'PREVIEW', 'EXPORT', 'DELETE_DATA');

-- AlterTable
ALTER TABLE "Workspace" ADD COLUMN     "districtId" TEXT;

-- CreateTable
CREATE TABLE "District" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "District_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DistrictActionAudit" (
    "id" TEXT NOT NULL,
    "operatorClerkUserId" TEXT NOT NULL,
    "districtId" TEXT NOT NULL,
    "action" "DistrictAction" NOT NULL,
    "outcome" "OperatorAuditOutcome" NOT NULL,
    "workspaceIds" TEXT[],
    "scopeDigest" TEXT,
    "deletionPreviewId" TEXT,
    "classGroupCount" INTEGER NOT NULL DEFAULT 0,
    "rosterStudentCount" INTEGER NOT NULL DEFAULT 0,
    "evidenceRecordCount" INTEGER NOT NULL DEFAULT 0,
    "evidencePhotoCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "DistrictActionAudit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "District_nameKey_key" ON "District"("nameKey");

-- CreateIndex
CREATE UNIQUE INDEX "DistrictActionAudit_deletionPreviewId_key" ON "DistrictActionAudit"("deletionPreviewId");

-- CreateIndex
CREATE INDEX "DistrictActionAudit_districtId_createdAt_idx" ON "DistrictActionAudit"("districtId", "createdAt");

-- CreateIndex
CREATE INDEX "DistrictActionAudit_operatorClerkUserId_createdAt_idx" ON "DistrictActionAudit"("operatorClerkUserId", "createdAt");

-- CreateIndex
CREATE INDEX "Workspace_districtId_id_idx" ON "Workspace"("districtId", "id");

-- AddForeignKey
ALTER TABLE "Workspace" ADD CONSTRAINT "Workspace_districtId_fkey" FOREIGN KEY ("districtId") REFERENCES "District"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

