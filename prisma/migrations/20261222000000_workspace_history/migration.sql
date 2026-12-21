-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "DistrictAction" ADD VALUE 'RENAME';
ALTER TYPE "DistrictAction" ADD VALUE 'ARCHIVE';
ALTER TYPE "DistrictAction" ADD VALUE 'RESTORE';
ALTER TYPE "DistrictAction" ADD VALUE 'TERMINATE';
ALTER TYPE "DistrictAction" ADD VALUE 'INVITE';
ALTER TYPE "DistrictAction" ADD VALUE 'CANCEL_INVITE';
ALTER TYPE "DistrictAction" ADD VALUE 'ACCEPT_INVITE';

-- DropIndex
DROP INDEX "Workspace_teacherProfileId_key";

-- AlterTable
ALTER TABLE "District" ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "revision" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "terminatedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Workspace" ADD COLUMN     "closedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "DistrictActionAudit" ADD COLUMN     "districtName" TEXT,
ADD COLUMN     "targetClerkUserId" TEXT;

-- CreateTable
CREATE TABLE "DistrictInvitation" (
    "id" TEXT NOT NULL,
    "districtId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "clerkInvitationId" TEXT,
    "operatorClerkUserId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DistrictInvitation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DistrictInvitation_email_key" ON "DistrictInvitation"("email");

-- CreateIndex
CREATE UNIQUE INDEX "DistrictInvitation_clerkInvitationId_key" ON "DistrictInvitation"("clerkInvitationId");

-- CreateIndex
CREATE INDEX "DistrictInvitation_districtId_idx" ON "DistrictInvitation"("districtId");

-- CreateIndex
CREATE INDEX "Workspace_teacherProfileId_idx" ON "Workspace"("teacherProfileId");

-- AddForeignKey
ALTER TABLE "DistrictInvitation" ADD CONSTRAINT "DistrictInvitation_districtId_fkey" FOREIGN KEY ("districtId") REFERENCES "District"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A teacher can have many historical assignments, one personal workspace,
-- and at most one workspace accepting teacher activity.
CREATE UNIQUE INDEX "Workspace_active_teacher" ON "Workspace" ("teacherProfileId") WHERE "closedAt" IS NULL;
CREATE UNIQUE INDEX "Workspace_personal_teacher" ON "Workspace" ("teacherProfileId") WHERE "districtId" IS NULL;

CREATE FUNCTION enforce_workspace_owner() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."districtId" IS DISTINCT FROM NEW."districtId"
     OR OLD."teacherProfileId" <> NEW."teacherProfileId"
     OR (OLD."districtId" IS NOT NULL AND OLD."closedAt" IS NOT NULL AND NEW."closedAt" IS NULL) THEN
    RAISE EXCEPTION 'Workspace ownership and ended assignments are permanent';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER workspace_owner BEFORE UPDATE ON "Workspace"
FOR EACH ROW EXECUTE FUNCTION enforce_workspace_owner();

-- Protect retained district data from the profile deletion cascade.
CREATE FUNCTION protect_district_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT FROM "Workspace" WHERE "teacherProfileId" = OLD.id AND "districtId" IS NOT NULL) THEN
    RAISE EXCEPTION 'District workspaces must be handled by district operations';
  END IF;
  RETURN OLD;
END $$;
CREATE TRIGGER district_history BEFORE DELETE ON "TeacherProfile"
FOR EACH ROW EXECUTE FUNCTION protect_district_history();
