import "server-only";

import { prisma } from "@/lib/db/prisma";
import { Prisma } from "@/lib/generated/prisma/client";

const QUIET_AFTER_MS = 14 * 86_400_000;
/** Enough for one line, so a long note is not sent to show its start. */
const NOTE_PREVIEW_LENGTH = 160;

type LatestEvidenceRow = {
  rosterStudentId: string;
  evidenceCount: number;
  evidenceDate: Date;
  notePreview: string | null;
  evidenceType: string | null;
  hasPhoto: boolean;
};

export type StudentEvidenceActivityDatabase = {
  /** Each active student's latest record, and how many they have. */
  listLatestEvidence(
    workspaceId: string,
    notePreviewLength: number
  ): Promise<LatestEvidenceRow[]>;
};

export type StudentEvidenceActivity = {
  evidenceCount: number;
  lastEvidenceDate: string;
  /** What the latest record says, or what it is when it has no note. */
  lastEvidence: string;
  /** Nothing has been saved about them in the last two weeks. */
  isQuiet: boolean;
};

const studentEvidenceActivityDatabase: StudentEvidenceActivityDatabase = {
  listLatestEvidence: (workspaceId, notePreviewLength) =>
    prisma.$queryRaw<LatestEvidenceRow[]>(Prisma.sql`
      SELECT DISTINCT ON (evidence."rosterStudentId")
        evidence."rosterStudentId",
        (count(*) OVER (PARTITION BY evidence."rosterStudentId"))::int AS "evidenceCount",
        evidence."evidenceDate",
        left(evidence."evidenceNote", ${notePreviewLength}::int) AS "notePreview",
        evidence."evidenceType",
        EXISTS (
          SELECT 1
          FROM "EvidencePhoto" photo
          WHERE photo."workspaceId" = evidence."workspaceId"
            AND photo."evidenceRecordId" = evidence.id
        ) AS "hasPhoto"
      FROM "EvidenceRecord" evidence
      JOIN "RosterStudent" student
        ON student."workspaceId" = evidence."workspaceId"
       AND student.id = evidence."rosterStudentId"
      WHERE evidence."workspaceId" = ${workspaceId}
        AND student."archivedAt" IS NULL
      ORDER BY
        evidence."rosterStudentId",
        evidence."evidenceDate" DESC,
        evidence."createdAt" DESC,
        evidence.id DESC
    `),
};

export async function listStudentEvidenceActivityForWorkspace(
  workspaceId: string,
  database: StudentEvidenceActivityDatabase = studentEvidenceActivityDatabase,
  now = Date.now()
): Promise<Map<string, StudentEvidenceActivity>> {
  const rows = await database.listLatestEvidence(workspaceId, NOTE_PREVIEW_LENGTH);

  return new Map(
    rows.map((row) => [
      row.rosterStudentId,
      {
        evidenceCount: row.evidenceCount,
        lastEvidenceDate: row.evidenceDate.toISOString(),
        lastEvidence:
          row.notePreview?.trim() ||
          (row.hasPhoto ? "Photo" : row.evidenceType?.trim() || "Evidence saved"),
        isQuiet: now - row.evidenceDate.getTime() > QUIET_AFTER_MS,
      },
    ])
  );
}
