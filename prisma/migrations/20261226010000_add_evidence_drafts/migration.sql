-- Unapproved drafts a teacher can resume on another device. Everything about the
-- observation is encrypted on the teacher's device with a key that never
-- reaches this database, so nothing here can be read or searched.
CREATE TYPE "EvidenceDraftOutcome" AS ENUM ('APPROVED', 'DISCARDED');

-- A one-way label for the teacher's draft code, never the code.
ALTER TABLE "Workspace" ADD COLUMN "draftKeyId" TEXT;

CREATE UNIQUE INDEX "Workspace_id_draftKeyId_key" ON "Workspace"("id", "draftKeyId");

CREATE TABLE "EvidenceDraft" (
  "id" TEXT NOT NULL,
  "workspaceId" TEXT NOT NULL,
  "keyId" TEXT,
  "sealedDraft" TEXT,
  "photoId" TEXT,
  "sealedPhoto" BYTEA,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "writeId" TEXT NOT NULL,
  "capturedAt" TIMESTAMP(3) NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "endedAs" "EvidenceDraftOutcome",

  CONSTRAINT "EvidenceDraft_pkey" PRIMARY KEY ("workspaceId", "id"),

  -- Nothing can keep a draft longer than seven days from its capture.
  CONSTRAINT "EvidenceDraft_seven_day_lifetime"
    CHECK ("expiresAt" = "capturedAt" + INTERVAL '7 days'),

  -- An open draft is sealed. An ended one keeps nothing the teacher made.
  CONSTRAINT "EvidenceDraft_ended_is_empty"
    CHECK (
      (
        "endedAs" IS NULL
        AND "keyId" IS NOT NULL
        AND "sealedDraft" IS NOT NULL
      )
      OR (
        "endedAs" IS NOT NULL
        AND "keyId" IS NULL
        AND "sealedDraft" IS NULL
        AND "photoId" IS NULL
        AND "sealedPhoto" IS NULL
      )
    ),

  -- Refuses readable text and image files, whatever code wrote them. The photo
  -- check reads one byte, so an edit to the text does not load the photo.
  CONSTRAINT "EvidenceDraft_only_sealed"
    CHECK (
      ("sealedDraft" IS NULL OR "sealedDraft" ~ '^v1\.[A-Za-z0-9_-]+$')
      AND (
        "sealedPhoto" IS NULL
        OR (
          "photoId" IS NOT NULL
          AND SUBSTRING("sealedPhoto" FROM 1 FOR 1) = '\x01'::BYTEA
        )
      )
    )
);

CREATE INDEX "EvidenceDraft_expiresAt_idx" ON "EvidenceDraft"("expiresAt");

ALTER TABLE "EvidenceDraft"
  ADD CONSTRAINT "EvidenceDraft_workspaceId_fkey"
  FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- Every open draft uses the teacher's current code, so none can be saved that
-- the teacher's devices could not open.
ALTER TABLE "EvidenceDraft"
  ADD CONSTRAINT "EvidenceDraft_workspaceId_keyId_fkey"
  FOREIGN KEY ("workspaceId", "keyId") REFERENCES "Workspace"("id", "draftKeyId")
  ON DELETE CASCADE ON UPDATE NO ACTION;
