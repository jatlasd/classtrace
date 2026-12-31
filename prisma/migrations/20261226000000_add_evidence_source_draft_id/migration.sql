-- Identifies the draft a record was approved from, so a retried save cannot
-- create a second record. Evidence saved before this column stays NULL.
ALTER TABLE "EvidenceRecord" ADD COLUMN "sourceDraftId" TEXT;

CREATE UNIQUE INDEX "EvidenceRecord_workspaceId_sourceDraftId_key"
ON "EvidenceRecord"("workspaceId", "sourceDraftId");
