import "server-only";

import { prisma } from "@/lib/db/prisma";
import {
  studentSavedEvidenceSelect,
  toStudentSavedEvidenceRecord,
  type StudentSavedEvidenceRecord,
  type StudentSavedEvidenceFromDatabase,
} from "@/lib/evidence/saved-evidence-record";
import { normalizeTag } from "@/lib/format-tag";
import type { Prisma } from "@/lib/generated/prisma/client";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

type EvidenceFeedWhere = Prisma.EvidenceRecordWhereInput;

export type EvidenceFeedDatabase = {
  countEvidence(where: EvidenceFeedWhere): Promise<number>;
  listEvidence(
    where: EvidenceFeedWhere,
    skip: number,
    take: number
  ): Promise<StudentSavedEvidenceFromDatabase[]>;
};

export type EvidenceFeedInput = {
  page: number;
  query: string;
};

export type EvidenceFeedPage = {
  records: StudentSavedEvidenceRecord[];
  page: number;
  totalMatches: number;
  hasNewer: boolean;
  hasOlder: boolean;
};

export const EVIDENCE_FEED_PAGE_SIZE = 20;
export const MAX_EVIDENCE_FEED_PAGE = 10_000;

const evidenceFeedDatabase: EvidenceFeedDatabase = {
  countEvidence: (where) => prisma.evidenceRecord.count({ where }),
  listEvidence: (where, skip, take) =>
    prisma.evidenceRecord.findMany({
      skip,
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

function substring(value: string) {
  return { contains: value, mode: "insensitive" as const };
}

export function normalizeEvidenceFeedQuery(query: string): string {
  return query.trim().slice(0, INPUT_LIMITS.evidenceSearch);
}

export function buildEvidenceFeedWhere(
  workspaceId: string,
  query: string
): EvidenceFeedWhere {
  const activeEvidence: EvidenceFeedWhere = {
    workspaceId,
    rosterStudent: {
      workspaceId,
      archivedAt: null,
    },
  };
  const trimmedQuery = normalizeEvidenceFeedQuery(query);

  if (!trimmedQuery) return activeEvidence;

  if (trimmedQuery.startsWith("@")) {
    const handle = trimmedQuery.slice(1).trim();
    return handle
      ? {
          ...activeEvidence,
          rosterStudent: {
            workspaceId,
            archivedAt: null,
            mentionHandle: substring(handle),
          },
        }
      : activeEvidence;
  }

  if (trimmedQuery.startsWith("#")) {
    const tag = normalizeTag(trimmedQuery).toLowerCase();
    return tag ? { ...activeEvidence, tags: { has: tag } } : activeEvidence;
  }

  const normalizedTag = normalizeTag(trimmedQuery).toLowerCase();
  return {
    ...activeEvidence,
    OR: [
      { evidenceNote: substring(trimmedQuery) },
      { summary: substring(trimmedQuery) },
      {
        rosterStudent: {
          workspaceId,
          archivedAt: null,
          OR: [
            { displayName: substring(trimmedQuery) },
            { mentionHandle: substring(trimmedQuery) },
          ],
        },
      },
      { classGroup: { name: substring(trimmedQuery) } },
      { evidenceType: substring(trimmedQuery) },
      { topic: substring(trimmedQuery) },
      { performance: substring(trimmedQuery) },
      { behavior: substring(trimmedQuery) },
      { followUpNotes: substring(trimmedQuery) },
      { tags: { has: normalizedTag } },
    ],
  };
}

export async function getEvidenceFeedPageForWorkspace(
  workspaceId: string,
  input: EvidenceFeedInput,
  database: EvidenceFeedDatabase = evidenceFeedDatabase
): Promise<EvidenceFeedPage> {
  const requestedPage =
    Number.isSafeInteger(input.page) &&
    input.page > 0 &&
    input.page <= MAX_EVIDENCE_FEED_PAGE
      ? input.page
      : 1;
  const where = buildEvidenceFeedWhere(workspaceId, input.query);
  const totalMatches = await database.countEvidence(where);
  const lastPage = Math.max(1, Math.ceil(totalMatches / EVIDENCE_FEED_PAGE_SIZE));
  const page = requestedPage <= lastPage ? requestedPage : 1;
  const records = await database.listEvidence(
    where,
    (page - 1) * EVIDENCE_FEED_PAGE_SIZE,
    EVIDENCE_FEED_PAGE_SIZE
  );

  return {
    records: records.map(toStudentSavedEvidenceRecord),
    page,
    totalMatches,
    hasNewer: page > 1,
    hasOlder: page * EVIDENCE_FEED_PAGE_SIZE < totalMatches,
  };
}
