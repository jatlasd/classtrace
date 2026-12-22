import "server-only";

import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";
import {
  presentText,
  savedEvidenceSelect,
  toSavedEvidenceRecord,
  type SavedEvidenceRecord,
  type SavedEvidenceFromDatabase,
} from "@/lib/evidence/saved-evidence-record";
import {
  normalizeStudentTimelineFilters,
  type StudentTimelineFilters,
} from "@/lib/evidence/student-timeline-query";
import {
  buildStudentTimelineWhere,
  findTimelineStudent,
  getStudentEvidenceFilterOptions,
  studentEvidenceOptionQueries,
  toTimelineStudent,
  type StudentEvidenceFilterOptions,
  type StudentTimelineDatabase,
  type StudentTimelineStudentRecord,
} from "@/lib/evidence/student-timeline-records";

type EvidenceWhere = Prisma.EvidenceRecordWhereInput;

const reportEvidenceSelect = {
  ...savedEvidenceSelect,
  classGroup: { select: { name: true } },
} as const;

type EvidenceRecordFindManyArgs = {
  where: EvidenceWhere;
  orderBy: [{ evidenceDate: "asc" }, { createdAt: "asc" }];
  select: typeof reportEvidenceSelect;
};

type ReportEvidenceFromDatabase = SavedEvidenceFromDatabase & {
  classGroup: { name: string } | null;
};

export type StudentReportDatabase = Pick<
  StudentTimelineDatabase,
  "rosterStudent" | "listStudentTags" | "listStudentTopics"
> & {
  evidenceRecord: {
    findMany(
      args: EvidenceRecordFindManyArgs
    ): Promise<ReportEvidenceFromDatabase[]>;
    count(args: { where: EvidenceWhere }): Promise<number>;
  };
};

type StudentReportEvidenceRecord = SavedEvidenceRecord & {
  classGroupName?: string;
};

export type StudentReportRecordsResult = {
  student: StudentTimelineStudentRecord;
  evidenceRecords: StudentReportEvidenceRecord[];
  totalEvidenceCount: number;
  options: StudentEvidenceFilterOptions;
};

const studentReportDatabase: StudentReportDatabase = {
  ...studentEvidenceOptionQueries,
  rosterStudent: {
    findFirst: (args) => prisma.rosterStudent.findFirst(args),
  },
  evidenceRecord: {
    findMany: (args) => prisma.evidenceRecord.findMany(args),
    count: (args) => prisma.evidenceRecord.count(args),
  },
};

function toReportEvidence(
  record: ReportEvidenceFromDatabase
): StudentReportEvidenceRecord {
  return {
    ...toSavedEvidenceRecord(record),
    ...presentText({ classGroupName: record.classGroup?.name }),
  };
}

export async function getStudentReportRecordsForWorkspace(
  workspaceId: string,
  studentId: string,
  filters: StudentTimelineFilters,
  database: StudentReportDatabase = studentReportDatabase
): Promise<StudentReportRecordsResult | null> {
  const student = await findTimelineStudent(workspaceId, studentId, database);

  if (!student) {
    return null;
  }

  const [evidenceRecords, totalEvidenceCount, options] = await Promise.all([
    database.evidenceRecord.findMany({
      where: buildStudentTimelineWhere(
        workspaceId,
        student.id,
        normalizeStudentTimelineFilters(filters)
      ),
      orderBy: [{ evidenceDate: "asc" }, { createdAt: "asc" }],
      select: reportEvidenceSelect,
    }),
    database.evidenceRecord.count({
      where: buildStudentTimelineWhere(workspaceId, student.id, {
        query: "",
        tags: [],
      }),
    }),
    getStudentEvidenceFilterOptions(workspaceId, student.id, database),
  ]);

  return {
    student: toTimelineStudent(student),
    evidenceRecords: evidenceRecords.map(toReportEvidence),
    totalEvidenceCount,
    options,
  };
}
