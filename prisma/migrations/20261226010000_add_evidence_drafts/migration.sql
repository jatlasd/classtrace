-- Unapproved drafts a teacher can resume on another device.
CREATE TYPE "EvidenceDraftOutcome" AS ENUM ('APPROVED', 'DISCARDED');

CREATE TABLE "EvidenceDraft" (
  "id" TEXT NOT NULL,
  "workspaceId" TEXT NOT NULL,
  "rosterStudentId" TEXT,
  "content" JSONB,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "writeId" TEXT NOT NULL,
  "capturedAt" TIMESTAMP(3) NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "endedAs" "EvidenceDraftOutcome",
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "EvidenceDraft_pkey" PRIMARY KEY ("workspaceId", "id"),

  -- Nothing can keep a draft longer than seven days from its capture.
  CONSTRAINT "EvidenceDraft_seven_day_lifetime"
    CHECK ("expiresAt" = "capturedAt" + INTERVAL '7 days'),

  -- An open draft has content. An ended one keeps no student information.
  CONSTRAINT "EvidenceDraft_ended_is_empty"
    CHECK (
      ("endedAs" IS NULL AND "content" IS NOT NULL)
      OR (
        "endedAs" IS NOT NULL
        AND "content" IS NULL
        AND "rosterStudentId" IS NULL
      )
    )
);

CREATE INDEX "EvidenceDraft_expiresAt_idx" ON "EvidenceDraft"("expiresAt");

ALTER TABLE "EvidenceDraft"
  ADD CONSTRAINT "EvidenceDraft_workspaceId_fkey"
  FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "EvidenceDraft"
  ADD CONSTRAINT "EvidenceDraft_workspaceId_rosterStudentId_fkey"
  FOREIGN KEY ("workspaceId", "rosterStudentId")
  REFERENCES "RosterStudent"("workspaceId", "id")
  ON DELETE CASCADE ON UPDATE CASCADE;
