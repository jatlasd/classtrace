-- Evidence-level archiving is removed. Records archived through the retired
-- archive flow are hidden today; dropping the column would silently resurface
-- them. Abort so an operator decides, per record, to restore (clear
-- "archivedAt") or permanently delete before this migration runs.
DO $$
DECLARE
  archived_count integer;
BEGIN
  SELECT count(*) INTO archived_count
  FROM "EvidenceRecord"
  WHERE "archivedAt" IS NOT NULL;

  IF archived_count > 0 THEN
    RAISE EXCEPTION 'Cannot remove evidence archiving: % archived evidence record(s) exist. Restore or permanently delete them before migrating.', archived_count;
  END IF;
END $$;

ALTER TABLE "EvidenceRecord" DROP COLUMN "archivedAt";
