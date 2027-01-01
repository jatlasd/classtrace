import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    evidenceRecord: {
      count: vi.fn(),
      findMany: vi.fn(),
    },
  },
}));

import {
  getRecentEvidenceForWorkspace,
  RECENT_EVIDENCE_LIMIT,
  type EvidenceFeedDatabase,
} from "@/lib/evidence/evidence-feed-records";

type EvidenceWhere = Parameters<EvidenceFeedDatabase["countEvidence"]>[0];
type DatabaseRecord = Awaited<
  ReturnType<EvidenceFeedDatabase["listEvidence"]>
>[number];

function buildRecord(overrides?: {
  id?: string;
  evidenceDate?: Date;
  createdAt?: Date;
  classGroup?: { name: string } | null;
}): DatabaseRecord {
  return {
    id: overrides?.id ?? "evidence_1",
    rosterStudentId: "student_mary",
    evidenceDate: overrides?.evidenceDate ?? new Date("2026-06-16T14:00:00.000Z"),
    evidenceNote: "used a reading strategy after one prompt",
    summary: "Mary - reading - Academic check-in",
    evidenceType: "Academic check-in",
    topic: "reading",
    performance: "worked through the passage",
    behavior: "used a strategy",
    tags: ["reading"],
    followUpNeeded: true,
    followUpNotes: "Review comprehension tomorrow",
    validatedAt: new Date("2026-06-16T14:05:00.000Z"),
    createdAt: overrides?.createdAt ?? new Date("2026-06-16T14:06:00.000Z"),
    rosterStudent: {
      id: "student_mary",
      displayName: "Mary",
      mentionHandle: "mary",
    },
    classGroup:
      overrides?.classGroup === undefined
        ? { name: "Reading group" }
        : overrides.classGroup,
    photo: null,
  };
}

function buildDatabase(
  records = [buildRecord()],
  totalCount = records.length
) {
  const calls = {
    count: [] as EvidenceWhere[],
    list: [] as { where: EvidenceWhere; take: number }[],
  };
  const database: EvidenceFeedDatabase = {
    countEvidence: async (where) => {
      calls.count.push(where);
      return totalCount;
    },
    listEvidence: async (where, take) => {
      calls.list.push({ where, take });
      return records;
    },
  };

  return { database, calls };
}

describe("getRecentEvidenceForWorkspace", () => {
  it("reads a bounded list for active students in one workspace", async () => {
    const { database, calls } = buildDatabase([buildRecord()], 21);

    const result = await getRecentEvidenceForWorkspace("workspace_1", database);

    const where = {
      workspaceId: "workspace_1",
      rosterStudent: { workspaceId: "workspace_1", archivedAt: null },
    };
    expect(calls.count).toEqual([where]);
    expect(calls.list).toEqual([{ where, take: RECENT_EVIDENCE_LIMIT }]);
    expect(result.totalCount).toBe(21);
  });

  it("returns a client-safe record while retaining photos and rendered fields", async () => {
    const record = {
      ...buildRecord(),
      photo: { id: "photo_1", width: 1200, height: 900 },
    };
    const { database } = buildDatabase([record]);

    const result = await getRecentEvidenceForWorkspace("workspace_1", database);

    expect(result.records[0]).toEqual({
      id: "evidence_1",
      rosterStudentId: "student_mary",
      studentDisplayName: "Mary",
      studentMentionHandle: "mary",
      classGroupName: "Reading group",
      evidenceDate: "2026-06-16T14:00:00.000Z",
      evidenceNote: "used a reading strategy after one prompt",
      summary: "Mary - reading - Academic check-in",
      evidenceType: "Academic check-in",
      hasPhoto: true,
      photoWidth: 1200,
      photoHeight: 900,
      topic: "reading",
      performance: "worked through the passage",
      behavior: "used a strategy",
      tags: ["reading"],
      followUpNeeded: true,
      followUpNotes: "Review comprehension tomorrow",
      validatedAt: "2026-06-16T14:05:00.000Z",
      createdAt: "2026-06-16T14:06:00.000Z",
    });
    expect(result.records[0]).not.toHaveProperty("workspaceId");
    expect(JSON.stringify(result.records[0])).not.toMatch(
      /rawNote|draftText|originalCapture|sourceText/i
    );
  });

  it("omits blank optional fields", async () => {
    const { database } = buildDatabase([
      {
        ...buildRecord({ classGroup: { name: " " } }),
        evidenceNote: " ",
        summary: "",
        evidenceType: " ",
        topic: " ",
        performance: "",
        behavior: " ",
        followUpNotes: "   ",
      },
    ]);

    const { records } = await getRecentEvidenceForWorkspace("workspace_1", database);

    for (const field of [
      "classGroupName",
      "evidenceNote",
      "summary",
      "evidenceType",
      "topic",
      "performance",
      "behavior",
      "followUpNotes",
    ]) {
      expect(records[0]).not.toHaveProperty(field);
    }
  });
});
