import "server-only";

import { prisma } from "@/lib/db/prisma";
import { normalizeTag } from "@/lib/format-tag";
import { Prisma } from "@/lib/generated/prisma/client";
import {
  normalizeStudentTimelineInput,
  studentTimelineDateRange,
  STUDENT_TIMELINE_PAGE_SIZE,
  type StudentTimelineFilters,
  type StudentTimelineInput,
} from "@/lib/evidence/student-timeline-query";
import { normalizeTopicOptions } from "@/lib/evidence/topic-options";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

type StudentTimelineWhere = Prisma.EvidenceRecordWhereInput;

type RosterStudentFindFirstArgs = {
  where: {
    workspaceId: string;
    id: string;
    archivedAt: null;
  };
  select: {
    id: true;
    displayName: true;
    mentionHandle: true;
    schoolLocalId: true;
    classGroup: {
      select: {
        name: true;
      };
    };
  };
};

type TimelineStudentFromDatabase = {
  id: string;
  displayName: string;
  mentionHandle: string;
  schoolLocalId: string | null;
  classGroup: { name: string } | null;
};

type TimelineEvidenceFromDatabase = {
  id: string;
  evidenceDate: Date;
  evidenceNote: string | null;
  summary: string | null;
  evidenceType: string | null;
  topic: string | null;
  performance: string | null;
  behavior: string | null;
  tags: string[];
  followUpNeeded: boolean;
  followUpNotes: string | null;
  validatedAt: Date;
  createdAt: Date;
  photo?: { id: string; width: number; height: number } | null;
};

type TimelineEvidenceAggregate = {
  _count: { _all: number };
  _min: { evidenceDate: Date | null };
  _max: { evidenceDate: Date | null };
};

export type StudentTimelineDatabase = {
  rosterStudent: {
    findFirst(
      args: RosterStudentFindFirstArgs
    ): Promise<TimelineStudentFromDatabase | null>;
  };
  aggregateEvidence(where: StudentTimelineWhere): Promise<TimelineEvidenceAggregate>;
  countEvidence(where: StudentTimelineWhere): Promise<number>;
  listEvidence(
    where: StudentTimelineWhere,
    skip: number,
    take: number
  ): Promise<TimelineEvidenceFromDatabase[]>;
  listStudentTags(
    workspaceId: string,
    studentId: string,
    limit: number
  ): Promise<string[]>;
  listStudentTopics(
    workspaceId: string,
    studentId: string,
    limit: number
  ): Promise<string[]>;
  countFollowUps(where: StudentTimelineWhere): Promise<number>;
  listTopStudentTags(
    workspaceId: string,
    studentId: string,
    limit: number
  ): Promise<StudentTimelineTagCount[]>;
};

export type StudentTimelineTagCount = {
  tag: string;
  count: number;
};

export type StudentTimelineStudentRecord = {
  id: string;
  displayName: string;
  mentionHandle: string;
  classGroupName?: string;
  schoolLocalId?: string;
};

export type StudentTimelineEvidenceRecord = {
  id: string;
  evidenceDate: string;
  evidenceNote?: string;
  summary?: string;
  evidenceType?: string;
  hasPhoto?: boolean;
  photoWidth?: number;
  photoHeight?: number;
  topic?: string;
  performance?: string;
  behavior?: string;
  tags: string[];
  followUpNeeded: boolean;
  followUpNotes?: string;
  validatedAt: string;
  createdAt: string;
};

export type StudentTimelineResult = {
  student: StudentTimelineStudentRecord;
  summary: {
    totalEvidenceCount: number;
    firstEvidenceDate?: string;
    lastEvidenceDate?: string;
    followUpCount: number;
    topTags: StudentTimelineTagCount[];
  };
  results: {
    records: StudentTimelineEvidenceRecord[];
    totalMatches: number;
    page: number;
    hasNewer: boolean;
    hasOlder: boolean;
  };
  options: StudentEvidenceFilterOptions;
};

export type StudentEvidenceFilterOptions = {
  tags: string[];
  topics: string[];
};

const evidenceSelect = {
  id: true,
  evidenceDate: true,
  evidenceNote: true,
  summary: true,
  evidenceType: true,
  topic: true,
  performance: true,
  behavior: true,
  tags: true,
  followUpNeeded: true,
  followUpNotes: true,
  validatedAt: true,
  createdAt: true,
  photo: { select: { id: true, width: true, height: true } },
} as const;

export const studentEvidenceOptionQueries: Pick<
  StudentTimelineDatabase,
  "listStudentTags" | "listStudentTopics"
> = {
  listStudentTags: async (workspaceId, studentId, limit) => {
    const rows = await prisma.$queryRaw<{ value: string }[]>(Prisma.sql`
      SELECT DISTINCT lower(regexp_replace(btrim(tag.value), '^#', '')) AS value
      FROM "EvidenceRecord" evidence
      JOIN "RosterStudent" student
        ON student."workspaceId" = evidence."workspaceId"
       AND student.id = evidence."rosterStudentId"
      CROSS JOIN LATERAL unnest(evidence.tags) AS tag(value)
      WHERE evidence."workspaceId" = ${workspaceId}
        AND evidence."rosterStudentId" = ${studentId}
        AND evidence."archivedAt" IS NULL
        AND student."archivedAt" IS NULL
        AND btrim(tag.value) <> ''
      ORDER BY value ASC
      LIMIT ${limit}
    `);

    return rows.map((row) => row.value);
  },
  listStudentTopics: async (workspaceId, studentId, limit) => {
    const rows = await prisma.evidenceRecord.findMany({
      where: {
        ...activeStudentEvidenceWhere(workspaceId, studentId),
        topic: { not: null },
      },
      distinct: ["topic"],
      orderBy: { topic: "asc" },
      select: { topic: true },
      take: limit,
    });

    return rows.flatMap((row) => (row.topic ? [row.topic] : []));
  },
};

const studentTimelineDatabase: StudentTimelineDatabase = {
  rosterStudent: {
    findFirst: (args) => prisma.rosterStudent.findFirst(args),
  },
  aggregateEvidence: (where) =>
    prisma.evidenceRecord.aggregate({
      where,
      _count: { _all: true },
      _min: { evidenceDate: true },
      _max: { evidenceDate: true },
    }),
  countEvidence: (where) => prisma.evidenceRecord.count({ where }),
  listEvidence: (where, skip, take) =>
    prisma.evidenceRecord.findMany({
      where,
      skip,
      take,
      orderBy: [
        { evidenceDate: "desc" },
        { createdAt: "desc" },
        { id: "desc" },
      ],
      select: evidenceSelect,
    }),
  ...studentEvidenceOptionQueries,
  countFollowUps: (where) =>
    prisma.evidenceRecord.count({ where: { ...where, followUpNeeded: true } }),
  listTopStudentTags: async (workspaceId, studentId, limit) => {
    const rows = await prisma.$queryRaw<{ value: string; count: bigint }[]>(Prisma.sql`
      SELECT lower(regexp_replace(btrim(tag.value), '^#', '')) AS value,
             count(DISTINCT evidence.id) AS count
      FROM "EvidenceRecord" evidence
      JOIN "RosterStudent" student
        ON student."workspaceId" = evidence."workspaceId"
       AND student.id = evidence."rosterStudentId"
      CROSS JOIN LATERAL unnest(evidence.tags) AS tag(value)
      WHERE evidence."workspaceId" = ${workspaceId}
        AND evidence."rosterStudentId" = ${studentId}
        AND evidence."archivedAt" IS NULL
        AND student."archivedAt" IS NULL
        AND btrim(tag.value) <> ''
      GROUP BY 1
      ORDER BY count DESC, value ASC
      LIMIT ${limit}
    `);

    return rows.map((row) => ({ tag: row.value, count: Number(row.count) }));
  },
};

export const STUDENT_TIMELINE_TOP_TAG_LIMIT = 4;

function optionalText(value: string | null): string | undefined {
  const trimmed = value?.trim();
  return trimmed || undefined;
}

function substring(value: string) {
  return { contains: value, mode: "insensitive" as const };
}

function activeStudentEvidenceWhere(
  workspaceId: string,
  studentId: string
): StudentTimelineWhere {
  return {
    workspaceId,
    rosterStudentId: studentId,
    archivedAt: null,
    rosterStudent: {
      workspaceId,
      id: studentId,
      archivedAt: null,
    },
  };
}

export function buildStudentTimelineWhere(
  workspaceId: string,
  studentId: string,
  filters: StudentTimelineFilters
): StudentTimelineWhere {
  const where = activeStudentEvidenceWhere(workspaceId, studentId);
  const query = filters.query.trim();

  if (query) {
    const normalizedTag = normalizeTag(query).toLowerCase();
    where.OR = [
      { evidenceNote: substring(query) },
      { summary: substring(query) },
      { evidenceType: substring(query) },
      { topic: substring(query) },
      { performance: substring(query) },
      { behavior: substring(query) },
      { followUpNotes: substring(query) },
      { tags: { has: normalizedTag } },
    ];
  }

  if (filters.evidenceType) where.evidenceType = filters.evidenceType;
  if (filters.topic) {
    where.topic = { equals: filters.topic, mode: "insensitive" };
  }
  if (filters.tags.length > 0) where.tags = { hasSome: filters.tags };
  const range = studentTimelineDateRange(filters);
  if (range.gte || range.lt) where.evidenceDate = range;

  return where;
}

function toTimelineStudent(
  student: TimelineStudentFromDatabase
): StudentTimelineStudentRecord {
  const timelineStudent: StudentTimelineStudentRecord = {
    id: student.id,
    displayName: student.displayName,
    mentionHandle: student.mentionHandle,
  };
  const classGroupName = optionalText(student.classGroup?.name ?? null);
  const schoolLocalId = optionalText(student.schoolLocalId);

  if (classGroupName) timelineStudent.classGroupName = classGroupName;
  if (schoolLocalId) timelineStudent.schoolLocalId = schoolLocalId;
  return timelineStudent;
}

function toTimelineEvidence(
  record: TimelineEvidenceFromDatabase
): StudentTimelineEvidenceRecord {
  const timelineRecord: StudentTimelineEvidenceRecord = {
    id: record.id,
    evidenceDate: record.evidenceDate.toISOString(),
    hasPhoto: Boolean(record.photo),
    tags: [...record.tags],
    followUpNeeded: record.followUpNeeded,
    validatedAt: record.validatedAt.toISOString(),
    createdAt: record.createdAt.toISOString(),
  };

  if (record.photo) {
    timelineRecord.photoWidth = record.photo.width;
    timelineRecord.photoHeight = record.photo.height;
  }

  const optionalFields = {
    evidenceNote: optionalText(record.evidenceNote),
    summary: optionalText(record.summary),
    evidenceType: optionalText(record.evidenceType),
    topic: optionalText(record.topic),
    performance: optionalText(record.performance),
    behavior: optionalText(record.behavior),
    followUpNotes: optionalText(record.followUpNotes),
  };
  Object.assign(
    timelineRecord,
    Object.fromEntries(
      Object.entries(optionalFields).filter((entry) => entry[1] !== undefined)
    )
  );
  return timelineRecord;
}

function normalizeStudentTags(tags: string[]): string[] {
  return [...new Set(tags.map((tag) => normalizeTag(tag).toLowerCase()))]
    .filter(Boolean)
    .sort((left, right) => left.localeCompare(right))
    .slice(0, INPUT_LIMITS.exploreTagOptions);
}

export async function getStudentEvidenceFilterOptions(
  workspaceId: string,
  studentId: string,
  database: Pick<
    StudentTimelineDatabase,
    "listStudentTags" | "listStudentTopics"
  > = studentEvidenceOptionQueries
): Promise<StudentEvidenceFilterOptions> {
  const [tags, topics] = await Promise.all([
    database.listStudentTags(
      workspaceId,
      studentId,
      INPUT_LIMITS.exploreTagOptions
    ),
    database.listStudentTopics(
      workspaceId,
      studentId,
      INPUT_LIMITS.exploreTopicOptions
    ),
  ]);

  return {
    tags: normalizeStudentTags(tags),
    topics: normalizeTopicOptions(topics, INPUT_LIMITS.exploreTopicOptions),
  };
}

async function findTimelineStudent(
  workspaceId: string,
  studentId: string,
  database: StudentTimelineDatabase
) {
  const normalizedStudentId = studentId.trim();
  if (
    !normalizedStudentId ||
    normalizedStudentId.length > INPUT_LIMITS.identifier
  ) {
    return null;
  }

  return database.rosterStudent.findFirst({
    where: {
      workspaceId,
      id: normalizedStudentId,
      archivedAt: null,
    },
    select: {
      id: true,
      displayName: true,
      mentionHandle: true,
      schoolLocalId: true,
      classGroup: {
        select: {
          name: true,
        },
      },
    },
  });
}

async function readTimelineResults(
  workspaceId: string,
  studentId: string,
  input: StudentTimelineInput,
  database: StudentTimelineDatabase
): Promise<StudentTimelineResult["results"]> {
  const filters = normalizeStudentTimelineInput(input);
  const where = buildStudentTimelineWhere(workspaceId, studentId, filters);
  const size = STUDENT_TIMELINE_PAGE_SIZE;
  const [totalMatches, firstPage] = await Promise.all([
    database.countEvidence(where),
    filters.page === 1 ? database.listEvidence(where, 0, size) : null,
  ]);
  const page = filters.page <= Math.ceil(totalMatches / size) ? filters.page : 1;
  const records = firstPage ?? await database.listEvidence(where, (page - 1) * size, size);
  return {
    records: records.map(toTimelineEvidence),
    totalMatches,
    page,
    hasNewer: page > 1,
    hasOlder: page * size < totalMatches,
  };
}

export async function getStudentTimelinePageForWorkspace(
  workspaceId: string,
  studentId: string,
  input: StudentTimelineInput,
  database: StudentTimelineDatabase = studentTimelineDatabase
) {
  const student = await findTimelineStudent(workspaceId, studentId, database);
  if (!student) return null;
  return { results: await readTimelineResults(workspaceId, student.id, input, database) };
}

export async function getStudentTimelineRecordsForWorkspace(
  workspaceId: string,
  studentId: string,
  input: StudentTimelineInput,
  database: StudentTimelineDatabase = studentTimelineDatabase
): Promise<StudentTimelineResult | null> {
  const student = await findTimelineStudent(workspaceId, studentId, database);
  if (!student) return null;

  const allEvidenceWhere = activeStudentEvidenceWhere(workspaceId, student.id);
  const [summary, results, options, followUpCount, topTags] =
    await Promise.all([
      database.aggregateEvidence(allEvidenceWhere),
      readTimelineResults(workspaceId, student.id, input, database),
      getStudentEvidenceFilterOptions(workspaceId, student.id, database),
      database.countFollowUps(allEvidenceWhere),
      database.listTopStudentTags(
        workspaceId,
        student.id,
        STUDENT_TIMELINE_TOP_TAG_LIMIT
      ),
    ]);

  return {
    student: toTimelineStudent(student),
    summary: {
      totalEvidenceCount: summary._count._all,
      ...(summary._min.evidenceDate
        ? { firstEvidenceDate: summary._min.evidenceDate.toISOString() }
        : {}),
      ...(summary._max.evidenceDate
        ? { lastEvidenceDate: summary._max.evidenceDate.toISOString() }
        : {}),
      followUpCount,
      topTags,
    },
    results,
    options,
  };
}
