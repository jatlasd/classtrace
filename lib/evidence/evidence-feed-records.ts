import "server-only";

import { prisma } from "@/lib/db/prisma";
import {
  studentSavedEvidenceSelect,
  toStudentSavedEvidenceRecord,
  type StudentSavedEvidenceRecord,
  type StudentSavedEvidenceFromDatabase,
} from "@/lib/evidence/saved-evidence-record";
import type { Prisma } from "@/lib/generated/prisma/client";

type EvidenceFeedWhere = Prisma.EvidenceRecordWhereInput;

export type EvidenceFeedDatabase = {
  countEvidence(where: EvidenceFeedWhere): Promise<number>;
  listEvidence(
    where: EvidenceFeedWhere,
    take: number
  ): Promise<StudentSavedEvidenceFromDatabase[]>;
};

/** The latest saved evidence, and how much there is in all. */
export type RecentEvidence = {
  records: StudentSavedEvidenceRecord[];
  totalCount: number;
};

export const RECENT_EVIDENCE_LIMIT = 15;

const evidenceFeedDatabase: EvidenceFeedDatabase = {
  countEvidence: (where) => prisma.evidenceRecord.count({ where }),
  listEvidence: (where, take) =>
    prisma.evidenceRecord.findMany({
      take,
      where,
      orderBy: [
        { evidenceDate: "desc" },
        { createdAt: "desc" },
        { id: "desc" },
      ],
      select: studentSavedEvidenceSelect,
    }),
};

export async function getRecentEvidenceForWorkspace(
  workspaceId: string,
  database: EvidenceFeedDatabase = evidenceFeedDatabase
): Promise<RecentEvidence> {
  const where: EvidenceFeedWhere = {
    workspaceId,
    rosterStudent: { workspaceId, archivedAt: null },
  };
  const [totalCount, records] = await Promise.all([
    database.countEvidence(where),
    database.listEvidence(where, RECENT_EVIDENCE_LIMIT),
  ]);

  return { records: records.map(toStudentSavedEvidenceRecord), totalCount };
}
