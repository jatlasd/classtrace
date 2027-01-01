import "server-only";

import { prisma } from "@/lib/db/prisma";
import { presentText } from "@/lib/evidence/saved-evidence-record";
import { normalizeTag } from "@/lib/format-tag";
import { normalizeIdentifier } from "@/lib/validation/normalize-identifier";

const studentSelect = {
  id: true,
  displayName: true,
  mentionHandle: true,
  schoolLocalId: true,
  classGroup: { select: { name: true } },
} as const;

const filingSelect = {
  evidenceDate: true,
  evidenceType: true,
  topic: true,
  tags: true,
  followUpNeeded: true,
  photo: { select: { id: true } },
} as const;

type StudentWhere = { workspaceId: string; id: string; archivedAt: null };

type FilingWhere = {
  workspaceId: string;
  rosterStudentId: string;
  rosterStudent: StudentWhere;
};

export type StudentEvidenceOverviewDatabase = {
  rosterStudent: {
    findFirst(args: {
      where: StudentWhere;
      select: typeof studentSelect;
    }): Promise<{
      id: string;
      displayName: string;
      mentionHandle: string;
      schoolLocalId: string | null;
      classGroup: { name: string } | null;
    } | null>;
  };
  evidenceRecord: {
    findMany(args: {
      where: FilingWhere;
      orderBy: { evidenceDate: "asc" };
      select: typeof filingSelect;
    }): Promise<
      {
        evidenceDate: Date;
        evidenceType: string | null;
        topic: string | null;
        tags: string[];
        followUpNeeded: boolean;
        photo: { id: string } | null;
      }[]
    >;
  };
};

export type OverviewStudent = {
  id: string;
  displayName: string;
  mentionHandle: string;
  classGroupName?: string;
  schoolLocalId?: string;
};

export type EvidenceCount = { label: string; count: number };

/** Who a student is, and how everything saved about them was filed. */
export type StudentEvidenceOverview = {
  student: OverviewStudent;
  evidenceCount: number;
  firstEvidenceDate?: string;
  lastEvidenceDate?: string;
  followUpCount: number;
  photoCount: number;
  /** Most used first. */
  types: EvidenceCount[];
  topics: EvidenceCount[];
  tags: EvidenceCount[];
};

/** Topics and tags are free text, so spellings that differ by case are one. */
function countLabels(labels: string[]): EvidenceCount[] {
  const counts = new Map<string, EvidenceCount>();
  for (const label of labels) {
    const key = label.toLocaleLowerCase("en");
    const counted = counts.get(key);
    if (counted) counted.count += 1;
    else counts.set(key, { label, count: 1 });
  }
  return [...counts.values()].sort(
    (left, right) =>
      right.count - left.count || left.label.localeCompare(right.label, "en")
  );
}

const presentLabels = (labels: (string | null)[]) =>
  labels.flatMap((label) => label?.trim() || []);

export async function getStudentEvidenceOverview(
  workspaceId: string,
  studentId: string,
  database: StudentEvidenceOverviewDatabase = prisma
): Promise<StudentEvidenceOverview | null> {
  const id = normalizeIdentifier(studentId);
  if (!id) return null;

  const studentWhere = { workspaceId, id, archivedAt: null };
  const [student, filings] = await Promise.all([
    database.rosterStudent.findFirst({
      where: studentWhere,
      select: studentSelect,
    }),
    database.evidenceRecord.findMany({
      where: { workspaceId, rosterStudentId: id, rosterStudent: studentWhere },
      orderBy: { evidenceDate: "asc" },
      select: filingSelect,
    }),
  ]);
  if (!student) return null;

  const first = filings.at(0);
  const last = filings.at(-1);
  return {
    student: {
      id: student.id,
      displayName: student.displayName,
      mentionHandle: student.mentionHandle,
      ...presentText({
        classGroupName: student.classGroup?.name,
        schoolLocalId: student.schoolLocalId,
      }),
    },
    evidenceCount: filings.length,
    ...(first ? { firstEvidenceDate: first.evidenceDate.toISOString() } : {}),
    ...(last ? { lastEvidenceDate: last.evidenceDate.toISOString() } : {}),
    followUpCount: filings.filter(({ followUpNeeded }) => followUpNeeded).length,
    photoCount: filings.filter(({ photo }) => photo).length,
    types: countLabels(presentLabels(filings.map(({ evidenceType }) => evidenceType))),
    topics: countLabels(presentLabels(filings.map(({ topic }) => topic))),
    tags: countLabels(
      filings.flatMap(({ tags }) => [
        ...new Set(
          presentLabels(tags.map((tag) => normalizeTag(tag).toLowerCase()))
        ),
      ])
    ),
  };
}
