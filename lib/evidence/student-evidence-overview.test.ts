import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));

import {
  getStudentEvidenceOverview,
  type StudentEvidenceOverviewDatabase,
} from "@/lib/evidence/student-evidence-overview";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

const mary = {
  id: "student_mary",
  displayName: "Mary",
  mentionHandle: "mary",
  schoolLocalId: " ",
  classGroup: { name: "Reading Support" },
};

const filing = {
  evidenceDate: new Date("2026-06-16T16:00:00.000Z"),
  evidenceType: "Academic check-in",
  topic: "Reading",
  tags: ["reading"],
  followUpNeeded: false,
  photo: null,
};

type Filing = Omit<typeof filing, "evidenceType" | "topic" | "photo"> & {
  evidenceType: string | null;
  topic: string | null;
  photo: { id: string } | null;
};

function buildDatabase(filings: Filing[], student: typeof mary | null = mary) {
  return {
    rosterStudent: { findFirst: vi.fn(async () => student) },
    evidenceRecord: { findMany: vi.fn(async () => filings) },
  } satisfies StudentEvidenceOverviewDatabase;
}

describe("getStudentEvidenceOverview", () => {
  it("reads only an active student of this workspace, and only their records", async () => {
    const database = buildDatabase([filing]);
    await getStudentEvidenceOverview("workspace_1", " student_mary ", database);

    const owned = {
      workspaceId: "workspace_1",
      id: "student_mary",
      archivedAt: null,
    };
    expect(database.rosterStudent.findFirst).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ where: owned })
    );
    expect(database.evidenceRecord.findMany).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        where: {
          workspaceId: "workspace_1",
          rosterStudentId: "student_mary",
          rosterStudent: owned,
        },
      })
    );
  });

  it("does not ask for what the notes say", async () => {
    const database = buildDatabase([filing]);
    await getStudentEvidenceOverview("workspace_1", "student_mary", database);

    const [{ select }] = database.evidenceRecord.findMany.mock
      .calls[0] as unknown as [{ select: Record<string, unknown> }];
    expect(Object.keys(select).sort()).toEqual([
      "evidenceDate",
      "evidenceType",
      "followUpNeeded",
      "photo",
      "tags",
      "topic",
    ]);
  });

  it("returns nothing for a missing, archived or unowned student", async () => {
    await expect(
      getStudentEvidenceOverview(
        "workspace_1",
        "student_elsewhere",
        buildDatabase([filing], null)
      )
    ).resolves.toBeNull();
  });

  it("rejects an oversized id before reading anything", async () => {
    const database = buildDatabase([]);
    await expect(
      getStudentEvidenceOverview(
        "workspace_1",
        "x".repeat(INPUT_LIMITS.identifier + 1),
        database
      )
    ).resolves.toBeNull();
    expect(database.rosterStudent.findFirst).not.toHaveBeenCalled();
    expect(database.evidenceRecord.findMany).not.toHaveBeenCalled();
  });

  it("counts each filing once per record, most used first", async () => {
    const overview = await getStudentEvidenceOverview(
      "workspace_1",
      "student_mary",
      buildDatabase([
        {
          ...filing,
          evidenceDate: new Date("2026-05-01T16:00:00.000Z"),
          tags: ["#Reading", "reading", "focus"],
          followUpNeeded: true,
        },
        { ...filing, topic: "reading", tags: ["support"], photo: { id: "photo" } },
        { ...filing, evidenceType: null, topic: " ", tags: ["support", "focus", "support"] },
      ])
    );

    expect(overview).toEqual({
      student: {
        id: "student_mary",
        displayName: "Mary",
        mentionHandle: "mary",
        classGroupName: "Reading Support",
      },
      evidenceCount: 3,
      firstEvidenceDate: "2026-05-01T16:00:00.000Z",
      lastEvidenceDate: "2026-06-16T16:00:00.000Z",
      followUpCount: 1,
      photoCount: 1,
      types: [{ label: "Academic check-in", count: 2 }],
      topics: [{ label: "Reading", count: 2 }],
      tags: [
        { label: "focus", count: 2 },
        { label: "support", count: 2 },
        { label: "reading", count: 1 },
      ],
    });
  });

  it("says nothing about dates when nothing is saved", async () => {
    const overview = await getStudentEvidenceOverview(
      "workspace_1",
      "student_mary",
      buildDatabase([])
    );
    expect(overview).toMatchObject({ evidenceCount: 0, types: [], tags: [] });
    expect(overview).not.toHaveProperty("lastEvidenceDate");
  });
});
