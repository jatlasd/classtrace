import { beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    rosterStudent: {
      findFirst: vi.fn(),
    },
    evidenceRecord: {
      create: vi.fn(),
    },
  },
}));

vi.mock("@/lib/monitoring/capture-operational-error", () => ({
  captureOperationalError: vi.fn(),
}));

import {
  saveValidatedEvidenceForWorkspace as saveValidatedEvidenceForWorkspaceDomain,
  type SaveValidatedEvidenceDatabase,
} from "@/lib/evidence/save-validated-evidence";
import type { DraftVersion } from "@/lib/drafts/draft-content";
import { DraftNotCurrentError } from "@/lib/drafts/evidence-drafts";
import { SAVED_EVIDENCE_CLASSIFICATION_LABELS } from "@/lib/evidence/evidence-classifications";
import { captureOperationalError } from "@/lib/monitoring/capture-operational-error";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

const now = new Date("2026-06-16T14:00:00.000Z");
const workspaceCreatedAt = new Date("2026-06-01T12:00:00.000Z");
type DomainArgs = Parameters<typeof saveValidatedEvidenceForWorkspaceDomain>[0];
type TestDomainArgs = Omit<DomainArgs, "workspaceCreatedAt" | "input"> & {
  input: Omit<
    DomainArgs["input"],
    | "sourceDraftId"
    | "draftRevision"
    | "evidenceDate"
    | "evidenceDateOffsetMinutes"
  > &
    Partial<
      Pick<
        DomainArgs["input"],
        | "sourceDraftId"
    | "draftRevision"
    | "evidenceDate"
    | "evidenceDateOffsetMinutes"
      >
    >;
};

function saveValidatedEvidenceForWorkspace(
  args: TestDomainArgs,
  database?: SaveValidatedEvidenceDatabase
) {
  return saveValidatedEvidenceForWorkspaceDomain(
    {
      ...args,
      workspaceCreatedAt,
      input: {
        ...args.input,
        sourceDraftId: args.input.sourceDraftId ?? "draft_1",
        draftRevision: args.input.draftRevision ?? 1,
        evidenceDate: args.input.evidenceDate ?? "2026-06-16",
        evidenceDateOffsetMinutes:
          args.input.evidenceDateOffsetMinutes ?? 240,
      },
    },
    database
  );
}
async function onePixelPng(): Promise<Uint8Array> {
  return sharp({
    create: {
      width: 1,
      height: 1,
      channels: 3,
      background: "white",
    },
  })
    .png()
    .toBuffer();
}

type StudentClassGroup = {
  id: string;
  workspaceId: string;
  archivedAt: Date | null;
};

function buildStudent(overrides?: {
  id?: string;
  workspaceId?: string;
  classGroupId?: string | null;
  archivedAt?: Date | null;
  classGroup?: StudentClassGroup | null;
}) {
  const classGroupId =
    overrides && "classGroupId" in overrides
      ? overrides.classGroupId ?? null
      : "class_group_1";

  return {
    id: overrides?.id ?? "student_mary",
    workspaceId: overrides?.workspaceId ?? "workspace_1",
    classGroupId,
    archivedAt: overrides?.archivedAt ?? null,
    classGroup:
      overrides && "classGroup" in overrides
        ? overrides.classGroup ?? null
        : classGroupId
          ? {
              id: classGroupId,
              workspaceId: overrides?.workspaceId ?? "workspace_1",
              archivedAt: null,
            }
          : null,
  };
}

function buildDatabase(options?: {
  student?: ReturnType<typeof buildStudent> | null;
  throwOnCreate?: boolean;
  existingEvidenceCount?: number;
}) {
  const calls: {
    findFirst: unknown[];
    create: unknown[];
  } = {
    findFirst: [],
    create: [],
  };

  const database = {
    rosterStudent: {
      findFirst: async (args) => {
        calls.findFirst.push(args);
        return options?.student === undefined
          ? buildStudent()
          : options.student;
      },
    },
    evidenceRecord: {
      findBySourceDraft: async () => null,
      create: async (args) => {
        calls.create.push(args);

        if (options?.throwOnCreate) {
          throw new Error("database unavailable");
        }

        return {
          id: "evidence_1",
          isFirstWorkspaceEvidence: (options?.existingEvidenceCount ?? 0) === 0,
        };
      },
    },
  } satisfies SaveValidatedEvidenceDatabase;

  return { database, calls };
}

describe("saveValidatedEvidenceForWorkspace", () => {
  it("saves honest photo-only evidence without fabricated text fields", async () => {
    const { database, calls } = buildDatabase();

    const result = await saveValidatedEvidenceForWorkspace(
      {
        workspaceId: "workspace_1",
        input: {
          rosterStudentId: "student_mary",
          evidenceDate: "2026-06-16",
          evidenceDateOffsetMinutes: 240,
          tags: [],
          photoBytes: await onePixelPng(),
        },
        now,
      },
      database
    );

    expect(result).toMatchObject({ success: true, evidenceId: "evidence_1" });
    expect(calls.create).toHaveLength(1);
    expect(calls.create[0]).toMatchObject({
      data: {
        workspaceId: "workspace_1",
        rosterStudentId: "student_mary",
        evidenceNote: undefined,
        summary: undefined,
        evidenceType: undefined,
        photo: {
          create: {
            workspaceId: "workspace_1",
            contentType: "image/webp",
            width: 1,
            height: 1,
          },
        },
      },
    });
  });

  it("saves reviewed structured text and a photo together", async () => {
    const { database, calls } = buildDatabase();

    const result = await saveValidatedEvidenceForWorkspace(
      {
        workspaceId: "workspace_1",
        input: {
          rosterStudentId: "student_mary",
          evidenceDate: "2026-06-16",
          evidenceDateOffsetMinutes: 240,
          evidenceNote: "Mary labeled the parts of the plant independently.",
          summary: "Mary labeled the parts of the plant independently.",
          evidenceType: "Academic check-in",
          tags: [],
          photoBytes: await onePixelPng(),
        },
        now,
      },
      database
    );

    expect(result).toMatchObject({ success: true, evidenceId: "evidence_1" });
    expect(calls.create[0]).toMatchObject({
      data: {
        evidenceNote: "Mary labeled the parts of the plant independently.",
        summary: "Mary labeled the parts of the plant independently.",
        evidenceType: "Academic check-in",
        photo: { create: { contentType: "image/webp" } },
      },
    });
  });

  it.each(["Unclear", "invented type"])(
    "rejects non-canonical evidence type %s without writing",
    async (evidenceType) => {
      const { database, calls } = buildDatabase();

      const result = await saveValidatedEvidenceForWorkspace(
        {
          workspaceId: "workspace_1",
          input: {
            rosterStudentId: "student_mary",
            evidenceNote: "Mary labeled the parts of the plant independently.",
            summary: "Mary labeled the parts of the plant independently.",
            evidenceType,
            tags: [],
          },
          now,
        },
        database
      );

      expect(result).toEqual({
        success: false,
        error: "Choose an evidence type from the list before saving evidence.",
      });
      expect(calls.findFirst).toEqual([]);
      expect(calls.create).toEqual([]);
    }
  );

  it.each(SAVED_EVIDENCE_CLASSIFICATION_LABELS)(
    "accepts canonical evidence type %s",
    async (evidenceType) => {
      const { database, calls } = buildDatabase();

      const result = await saveValidatedEvidenceForWorkspace(
        {
          workspaceId: "workspace_1",
          input: {
            rosterStudentId: "student_mary",
            evidenceNote: "Mary labeled the parts of the plant independently.",
            summary: "Mary labeled the parts of the plant independently.",
            evidenceType,
            tags: [],
          },
          now,
        },
        database
      );

      expect(result).toMatchObject({
        success: true,
        evidenceId: "evidence_1",
      });
      expect(calls.create).toHaveLength(1);
      expect(calls.create[0]).toMatchObject({
        data: { evidenceType },
      });
    }
  );

  it("rejects note and photo evidence without reviewed structured details", async () => {
    const { database, calls } = buildDatabase();

    const result = await saveValidatedEvidenceForWorkspace(
      {
        workspaceId: "workspace_1",
        input: {
          rosterStudentId: "student_mary",
          evidenceNote: "Mary labeled the parts of the plant independently.",
          tags: [],
          photoBytes: await onePixelPng(),
        },
        now,
      },
      database
    );

    expect(result).toEqual({
      success: false,
      error: "Add a summary before saving evidence.",
    });
    expect(calls.findFirst).toEqual([]);
    expect(calls.create).toEqual([]);
  });

  it("saves structured evidence scoped to one active roster student", async () => {
    const { database, calls } = buildDatabase();

    const result = await saveValidatedEvidenceForWorkspace(
      {
        workspaceId: "workspace_1",
        input: {
          rosterStudentId: "student_mary",
          evidenceDate: "2026-06-16",
          evidenceDateOffsetMinutes: 240,
          evidenceNote: "Mary worked through the reading passage.",
          summary: "Mary - reading - Academic check-in",
          evidenceType: "Academic check-in",
          topic: "reading",
          performance: "worked through the passage",
          behavior: ["used a strategy"],
          tags: ["#Reading", "check-in"],
          followUpNotes: ["Review comprehension tomorrow"],
        },
        now,
      },
      database
    );

    expect(result).toEqual({
      success: true,
      evidenceId: "evidence_1",
      isFirstWorkspaceEvidence: true,
    });
    expect(calls.findFirst).toEqual([
      {
        where: {
          id: "student_mary",
          workspaceId: "workspace_1",
          archivedAt: null,
        },
        select: {
          id: true,
          workspaceId: true,
          classGroupId: true,
          archivedAt: true,
          classGroup: {
            select: {
              id: true,
              workspaceId: true,
              archivedAt: true,
            },
          },
        },
      },
    ]);
    expect(calls.create).toHaveLength(1);
    expect(calls.create[0]).toEqual({
      data: {
        workspaceId: "workspace_1",
        rosterStudentId: "student_mary",
        classGroupId: "class_group_1",
        evidenceDate: new Date("2026-06-16T16:00:00.000Z"),
        evidenceNote: "Mary worked through the reading passage.",
        summary: "Mary - reading - Academic check-in",
        evidenceType: "Academic check-in",
        topic: "reading",
        performance: "worked through the passage",
        behavior: "used a strategy",
        tags: ["reading", "check-in"],
        followUpNeeded: true,
        followUpNotes: "Review comprehension tomorrow",
        sourceDraftId: "draft_1",
        validatedAt: now,
      },
      draftRevision: 1,
      select: { id: true },
    });
    expect(JSON.stringify(calls.create[0])).not.toMatch(
      /rawNote|draftText|originalCapture|sourceText/i
    );
  });

  it("does not repeat the first-save payoff after the workspace has evidence", async () => {
    const { database } = buildDatabase({ existingEvidenceCount: 1 });

    const result = await saveValidatedEvidenceForWorkspace(
      {
        workspaceId: "workspace_1",
        input: {
          rosterStudentId: "student_mary",
          evidenceNote: "Mary worked through the reading passage.",
          summary: "Mary - reading",
          evidenceType: "Academic check-in",
          tags: [],
        },
        now,
      },
      database
    );

    expect(result).toEqual({
      success: true,
      evidenceId: "evidence_1",
      isFirstWorkspaceEvidence: false,
    });
  });

  it("rejects a missing roster student id", async () => {
    const { database, calls } = buildDatabase();

    const result = await saveValidatedEvidenceForWorkspace(
      {
        workspaceId: "workspace_1",
        input: {
          rosterStudentId: " ",
          evidenceNote: "Mary worked through the reading passage.",
          summary: "Mary - reading - Academic check-in",
          evidenceType: "Academic check-in",
          tags: [],
        },
        now,
      },
      database
    );

    expect(result).toEqual({
      success: false,
      error: "Choose one student before saving evidence.",
    });
    expect(calls.findFirst).toEqual([]);
    expect(calls.create).toEqual([]);
  });

  it("rejects missing evidence note", async () => {
    const { database, calls } = buildDatabase();

    const result = await saveValidatedEvidenceForWorkspace(
      {
        workspaceId: "workspace_1",
        input: {
          rosterStudentId: "student_mary",
          evidenceNote: " ",
          summary: "Mary - reading - Academic check-in",
          evidenceType: "Academic check-in",
          tags: [],
        },
        now,
      },
      database
    );

    expect(result).toEqual({
      success: false,
      error: "Add an evidence note or photo before saving evidence.",
    });
    expect(calls.findFirst).toEqual([]);
    expect(calls.create).toEqual([]);
  });
  it("rejects missing summary", async () => {
    const { database, calls } = buildDatabase();

    const result = await saveValidatedEvidenceForWorkspace(
      {
        workspaceId: "workspace_1",
        input: {
          rosterStudentId: "student_mary",
          evidenceNote: "Mary worked through the reading passage.",
          summary: " ",
          evidenceType: "Academic check-in",
          tags: [],
        },
        now,
      },
      database
    );

    expect(result).toEqual({
      success: false,
      error: "Add a summary before saving evidence.",
    });
    expect(calls.findFirst).toEqual([]);
    expect(calls.create).toEqual([]);
  });

  it("rejects missing evidence type", async () => {
    const { database, calls } = buildDatabase();

    const result = await saveValidatedEvidenceForWorkspace(
      {
        workspaceId: "workspace_1",
        input: {
          rosterStudentId: "student_mary",
          evidenceNote: "Mary worked through the reading passage.",
          summary: "Mary - reading",
          evidenceType: " ",
          tags: [],
        },
        now,
      },
      database
    );

    expect(result).toEqual({
      success: false,
      error: "Choose an evidence type before saving evidence.",
    });
    expect(calls.findFirst).toEqual([]);
    expect(calls.create).toEqual([]);
  });

  it("rejects a student outside the current active workspace roster", async () => {
    const { database, calls } = buildDatabase({ student: null });

    const result = await saveValidatedEvidenceForWorkspace(
      {
        workspaceId: "workspace_1",
        input: {
          rosterStudentId: "student_other",
          evidenceNote: "Mary worked through the reading passage.",
          summary: "Mary - reading",
          evidenceType: "Academic check-in",
          tags: [],
        },
        now,
      },
      database
    );

    expect(result).toEqual({
      success: false,
      error: "This student could not be found in your roster.",
    });
    expect(calls.findFirst).toHaveLength(1);
    expect(calls.create).toEqual([]);
  });

  it("does not save evidence for archived students", async () => {
    const { database, calls } = buildDatabase({ student: null });

    const result = await saveValidatedEvidenceForWorkspace(
      {
        workspaceId: "workspace_1",
        input: {
          rosterStudentId: "student_archived",
          evidenceNote: "Mary worked through the reading passage.",
          summary: "Mary - reading",
          evidenceType: "Academic check-in",
          tags: [],
        },
        now,
      },
      database
    );

    expect(calls.findFirst[0]).toEqual(
      expect.objectContaining({
        where: expect.objectContaining({ archivedAt: null }),
      })
    );
    expect(result).toEqual({
      success: false,
      error: "This student could not be found in your roster.",
    });
    expect(calls.create).toEqual([]);
  });

  it("returns a safe generic error when create fails", async () => {
    const { database } = buildDatabase({ throwOnCreate: true });

    const result = await saveValidatedEvidenceForWorkspace(
      {
        workspaceId: "workspace_1",
        input: {
          rosterStudentId: "student_mary",
          evidenceNote: "Mary worked through the reading passage.",
          summary: "Mary - reading",
          evidenceType: "Academic check-in",
          tags: [],
        },
        now,
      },
      database
    );

    expect(result).toEqual({
      success: false,
      error: "Failed to save evidence.",
    });
  });

  it("rejects an active student without an active class", async () => {
    const { database, calls } = buildDatabase({
      student: buildStudent({ classGroupId: null }),
    });

    const result = await saveValidatedEvidenceForWorkspace(
      {
        workspaceId: "workspace_1",
        input: {
          rosterStudentId: "student_mary",
          evidenceNote: "Mary worked through the reading passage.",
          summary: "Mary - reading",
          evidenceType: "Academic check-in",
          tags: [],
        },
        now,
      },
      database
    );

    expect(result).toEqual({
      success: false,
      error: "Assign this student to an active class before saving evidence.",
    });
    expect(calls.create).toEqual([]);
  });

  it("rejects an active student with a stale class relationship", async () => {
    const { database, calls } = buildDatabase({
      student: buildStudent({
        classGroupId: "class_stale",
        classGroup: null,
      }),
    });

    const result = await saveValidatedEvidenceForWorkspace(
      {
        workspaceId: "workspace_1",
        input: {
          rosterStudentId: "student_mary",
          evidenceNote: "Mary worked through the reading passage.",
          summary: "Mary - reading",
          evidenceType: "Academic check-in",
          tags: [],
        },
        now,
      },
      database
    );

    expect(result).toEqual({
      success: false,
      error: "Assign this student to an active class before saving evidence.",
    });
    expect(calls.create).toEqual([]);
  });

  it("rejects an active student assigned to an archived class", async () => {
    const { database, calls } = buildDatabase({
      student: buildStudent({
        classGroupId: "class_archived",
        classGroup: {
          id: "class_archived",
          workspaceId: "workspace_1",
          archivedAt: new Date("2026-06-01T00:00:00.000Z"),
        },
      }),
    });

    const result = await saveValidatedEvidenceForWorkspace(
      {
        workspaceId: "workspace_1",
        input: {
          rosterStudentId: "student_mary",
          evidenceNote: "Mary worked through the reading passage.",
          summary: "Mary - reading",
          evidenceType: "Academic check-in",
          tags: [],
        },
        now,
      },
      database
    );

    expect(result).toEqual({
      success: false,
      error: "Assign this student to an active class before saving evidence.",
    });
    expect(calls.create).toEqual([]);
  });

  it("rejects an active student assigned to a class outside the workspace", async () => {
    const { database, calls } = buildDatabase({
      student: buildStudent({
        classGroupId: "class_other",
        classGroup: {
          id: "class_other",
          workspaceId: "workspace_other",
          archivedAt: null,
        },
      }),
    });

    const result = await saveValidatedEvidenceForWorkspace(
      {
        workspaceId: "workspace_1",
        input: {
          rosterStudentId: "student_mary",
          evidenceNote: "Mary worked through the reading passage.",
          summary: "Mary - reading",
          evidenceType: "Academic check-in",
          tags: [],
        },
        now,
      },
      database
    );

    expect(result).toEqual({
      success: false,
      error: "Assign this student to an active class before saving evidence.",
    });
    expect(calls.create).toEqual([]);
  });

  it("rejects malformed client lists before database access", async () => {
    const { database, calls } = buildDatabase();
    const malformedInput = {
      rosterStudentId: "student_mary",
      evidenceNote: "Mary worked through the reading passage.",
      summary: "Mary - reading",
      evidenceType: "Academic check-in",
      rawNote: "@Mary raw draft should not persist",
      draftText: "browser draft should not persist",
      originalCapture: "original capture should not persist",
      sourceText: "source text should not persist",
      topic: 123,
      performance: null,
      behavior: ["used a strategy", 42, " "],
      tags: undefined,
      followUpNotes: "not an array",
    } as unknown as Parameters<typeof saveValidatedEvidenceForWorkspace>[0]["input"];

    const result = await saveValidatedEvidenceForWorkspace(
      {
        workspaceId: "workspace_1",
        input: malformedInput,
        now,
      },
      database
    );

    expect(result).toEqual({
      success: false,
      error: "Behavior entries must contain text only.",
    });
    expect(calls.findFirst).toEqual([]);
    expect(calls.create).toEqual([]);
  });

  it("normalizes valid optional text without accepting raw capture fields", async () => {
    const { database, calls } = buildDatabase();
    const input = {
      rosterStudentId: "student_mary",
      evidenceNote: "Mary worked through the reading passage.",
      summary: "Mary - reading",
      evidenceType: "Academic check-in",
      rawNote: "@Mary raw draft should not persist",
      topic: "  reading  ",
      behavior: [" used a strategy ", " "],
      tags: [" #Reading "],
      followUpNotes: [" "],
    } as unknown as Parameters<typeof saveValidatedEvidenceForWorkspace>[0]["input"];

    const result = await saveValidatedEvidenceForWorkspace(
      { workspaceId: "workspace_1", input, now },
      database
    );

    expect(result).toEqual({
      success: true,
      evidenceId: "evidence_1",
      isFirstWorkspaceEvidence: true,
    });
    expect(calls.create[0]).toEqual(
      expect.objectContaining({
        data: expect.objectContaining({
          topic: "reading",
          performance: undefined,
          behavior: "used a strategy",
          tags: ["reading"],
          followUpNeeded: false,
          followUpNotes: undefined,
        }),
      })
    );
    expect(JSON.stringify(calls.create[0])).not.toMatch(
      /rawNote|draftText|originalCapture|sourceText|browser draft|raw draft/i
    );
  });

  it("rejects oversized evidence fields and collections before database access", async () => {
    const { database, calls } = buildDatabase();
    const baseInput = {
      rosterStudentId: "student_mary",
      evidenceNote: "Mary worked through the reading passage.",
      summary: "Mary - reading",
      evidenceType: "Academic check-in",
      tags: [],
    };

    const oversizedNote = await saveValidatedEvidenceForWorkspace(
      {
        workspaceId: "workspace_1",
        input: {
          ...baseInput,
          evidenceNote: "x".repeat(INPUT_LIMITS.evidenceNote + 1),
        },
      },
      database
    );
    const tooManyTags = await saveValidatedEvidenceForWorkspace(
      {
        workspaceId: "workspace_1",
        input: {
          ...baseInput,
          tags: Array.from(
            { length: INPUT_LIMITS.tagsPerEvidence + 1 },
            (_, index) => `tag-${index}`
          ),
        },
      },
      database
    );

    expect(oversizedNote).toMatchObject({ success: false });
    expect(tooManyTags).toMatchObject({ success: false });
    expect(calls.findFirst).toEqual([]);
    expect(calls.create).toEqual([]);
  });

  it("rejects malformed evidence dates instead of silently using the current time", async () => {
    const { database, calls } = buildDatabase();

    const result = await saveValidatedEvidenceForWorkspace(
      {
        workspaceId: "workspace_1",
        input: {
          rosterStudentId: "student_mary",
          evidenceDate: "not-a-date",
          evidenceNote: "Mary worked through the reading passage.",
          summary: "Mary - reading",
          evidenceType: "Academic check-in",
          tags: [],
        },
      },
      database
    );

    expect(result).toEqual({
      success: false,
      error: "Use a valid evidence date.",
    });
    expect(calls.findFirst).toEqual([]);
    expect(calls.create).toEqual([]);
  });

  it("rejects a missing reviewed evidence date", async () => {
    const { database, calls } = buildDatabase();

    const result = await saveValidatedEvidenceForWorkspaceDomain(
      {
        workspaceId: "workspace_1",
        workspaceCreatedAt,
        input: {
          sourceDraftId: "draft_1",
          draftRevision: 1,
          rosterStudentId: "student_mary",
          evidenceDate: undefined as unknown as string,
          evidenceDateOffsetMinutes: 240,
          evidenceNote: "Mary worked through the reading passage.",
          summary: "Mary - reading",
          evidenceType: "Academic check-in",
          tags: [],
        },
        now,
      },
      database
    );

    expect(result).toEqual({
      success: false,
      error: "Use a valid evidence date.",
    });
    expect(calls.findFirst).toEqual([]);
    expect(calls.create).toEqual([]);
  });

  it.each([
    ["2026-05-31", 0],
    ["2026-06-17", 0],
    ["2026-06-16", 841],
  ])(
    "rejects evidence dates outside the workspace and teacher-local window",
    async (evidenceDate, evidenceDateOffsetMinutes) => {
      const { database, calls } = buildDatabase();

      const result = await saveValidatedEvidenceForWorkspace(
        {
          workspaceId: "workspace_1",
          input: {
            rosterStudentId: "student_mary",
            evidenceDate,
            evidenceDateOffsetMinutes,
            evidenceNote: "Mary worked through the reading passage.",
            summary: "Mary - reading - Academic check-in",
            evidenceType: "Academic check-in",
            tags: [],
          },
          now,
        },
        database
      );

      expect(result).toEqual({
        success: false,
        error: "Use a valid evidence date.",
      });
      expect(calls.findFirst).toEqual([]);
      expect(calls.create).toEqual([]);
    }
  );
});

describe("retrying the save of one approved draft", () => {
  type CreateArgs = Parameters<
    SaveValidatedEvidenceDatabase["evidenceRecord"]["create"]
  >[0];

  const approved = {
    sourceDraftId: "draft_1",
    rosterStudentId: "student_mary",
    evidenceNote: "Mary worked through the reading passage.",
    summary: "Mary - reading",
    evidenceType: "Academic check-in",
    topic: "reading",
    performance: "independent",
    behavior: ["used a strategy"],
    tags: ["reading"],
    followUpNotes: ["Review comprehension tomorrow"],
  };

  /** Stores records the way the unique workspace and draft key does. */
  function buildStore() {
    const records = new Map<string, CreateArgs["data"] & { id: string }>();
    const key = (workspaceId: string, draftId: string) =>
      `${workspaceId}/${draftId}`;
    const state = {
      records,
      student: buildStudent() as ReturnType<typeof buildStudent> | null,
      beforeCreate: undefined as undefined | (() => Promise<unknown>),
      loseReplyAfterCommit: false,
      failLookups: false,
    };
    const database = {
      rosterStudent: {
        findFirst: async (args) =>
          state.student && {
            ...state.student,
            workspaceId: args.where.workspaceId,
            classGroup: state.student.classGroup && {
              ...state.student.classGroup,
              workspaceId: args.where.workspaceId,
            },
          },
      },
      evidenceRecord: {
        findBySourceDraft: async ({ workspaceId, sourceDraftId }) => {
          if (state.failLookups) throw new Error("lookup unavailable");
          const saved = records.get(key(workspaceId, sourceDraftId));
          if (!saved) return null;
          return {
            id: saved.id,
            isFirstWorkspaceEvidence: records.size === 1,
            rosterStudentId: saved.rosterStudentId,
            evidenceDate: saved.evidenceDate,
            evidenceNote: saved.evidenceNote ?? null,
            evidenceType: saved.evidenceType ?? null,
            topic: saved.topic ?? null,
            performance: saved.performance ?? null,
            behavior: saved.behavior ?? null,
            tags: saved.tags,
            followUpNotes: saved.followUpNotes ?? null,
            photo: saved.photo
              ? { imageData: saved.photo.create.imageData }
              : null,
          };
        },
        create: async ({ data }) => {
          const beforeCreate = state.beforeCreate;
          state.beforeCreate = undefined;
          await beforeCreate?.();
          const recordKey = key(data.workspaceId, data.sourceDraftId);
          if (records.has(recordKey)) {
            throw Object.assign(new Error("unique"), { code: "P2002" });
          }
          const id = `evidence_${records.size + 1}`;
          records.set(recordKey, { ...data, id });
          if (state.loseReplyAfterCommit) throw new Error("connection closed");
          return { id, isFirstWorkspaceEvidence: records.size === 1 };
        },
      },
    } satisfies SaveValidatedEvidenceDatabase;

    const save = (
      changes: Partial<TestDomainArgs["input"]> = {},
      workspaceId = "workspace_1"
    ) =>
      saveValidatedEvidenceForWorkspace(
        { workspaceId, input: { ...approved, ...changes }, now },
        database
      );
    return { state, save };
  }

  beforeEach(() => {
    vi.mocked(captureOperationalError).mockClear();
  });

  it("returns the original record for an identical retry", async () => {
    const { state, save } = buildStore();

    const first = await save();
    const retry = await save();

    expect(first).toEqual({
      success: true,
      evidenceId: "evidence_1",
      isFirstWorkspaceEvidence: true,
    });
    expect(retry).toEqual(first);
    expect(state.records.size).toBe(1);
  });

  it("still confirms the save after the student is archived, moved or renamed", async () => {
    const { state, save } = buildStore();
    const first = await save();

    state.student = null;
    expect(await save()).toEqual(first);

    state.student = buildStudent({ classGroupId: "class_group_2" });
    expect(await save({ summary: "Mary B. - reading" })).toEqual(first);
    expect(state.records.size).toBe(1);
  });

  it("reports success when the commit landed but its reply was lost", async () => {
    const { state, save } = buildStore();
    state.loseReplyAfterCommit = true;

    expect(await save()).toMatchObject({
      success: true,
      evidenceId: "evidence_1",
    });
    expect(state.records.size).toBe(1);
    expect(captureOperationalError).not.toHaveBeenCalled();
  });

  it("returns the winning record when two requests save the draft at once", async () => {
    const { state, save } = buildStore();
    let winner: unknown;
    state.beforeCreate = async () => {
      winner = await save();
    };

    const loser = await save();

    expect(winner).toMatchObject({ success: true, evidenceId: "evidence_1" });
    expect(loser).toEqual(winner);
    expect(state.records.size).toBe(1);
  });

  it.each([
    ["student", { rosterStudentId: "student_jeff" }],
    ["date", { evidenceDate: "2026-06-15" }],
    ["note", { evidenceNote: "Mary read the passage twice." }],
    ["type", { evidenceType: "Progress monitoring" }],
    ["topic", { topic: "fluency" }],
    ["performance", { performance: undefined }],
    ["behavior", { behavior: [] }],
    ["tags", { tags: ["reading", "fluency"] }],
    ["follow-up", { followUpNotes: [] }],
  ])(
    "keeps the saved record and says so when the %s changed before the retry",
    async (_field, changes) => {
      const { state, save } = buildStore();
      await save();
      const before = structuredClone([...state.records.values()]);

      const retry = await save(changes);

      expect(retry).toMatchObject({
        success: false,
        draft: { status: "ended", as: "approved" },
      });
      expect(!retry.success && retry.error).toMatch(/already saved/i);
      expect([...state.records.values()]).toEqual(before);
    }
  );

  it("treats the same photo as a retry and a replaced photo as a change", async () => {
    const { state, save } = buildStore();
    const photoBytes = await onePixelPng();
    const otherPhoto = await sharp({
      create: { width: 1, height: 1, channels: 3, background: "black" },
    })
      .png()
      .toBuffer();

    const first = await save({ photoBytes });

    expect(await save({ photoBytes })).toEqual(first);
    for (const changed of [otherPhoto, undefined]) {
      expect(await save({ photoBytes: changed })).toMatchObject({
        success: false,
        draft: { status: "ended", as: "approved" },
      });
    }
    expect(state.records.size).toBe(1);
  });

  it("keeps separate drafts and separate workspaces apart", async () => {
    const { state, save } = buildStore();

    await save();
    await save({ sourceDraftId: "draft_2" });
    await save({}, "workspace_2");

    expect([...state.records.keys()]).toEqual([
      "workspace_1/draft_1",
      "workspace_1/draft_2",
      "workspace_2/draft_1",
    ]);
  });

  it("reports the original failure when nothing can be confirmed", async () => {
    const { state, save } = buildStore();
    const failure = new Error("database unavailable");
    state.beforeCreate = async () => {
      state.failLookups = true;
      throw failure;
    };

    expect(await save()).toEqual({
      success: false,
      error: "Failed to save evidence.",
    });
    expect(captureOperationalError).toHaveBeenCalledWith(
      "evidence.save",
      failure
    );
    expect(state.records.size).toBe(0);
  });

  it.each([
    [
      "changed",
      {
        status: "changed",
        draft: { id: "draft_1", revision: 4 } as DraftVersion,
      },
      /changed on another device/,
    ],
    ["ended", { status: "ended", as: "discarded" }, /no longer open/],
  ] as const)(
    "saves nothing when the draft %s after it was reviewed",
    async (_label, moved, error) => {
      const { state, save } = buildStore();
      state.beforeCreate = async () => {
        throw new DraftNotCurrentError(moved);
      };

      expect(await save()).toEqual({
        success: false,
        draft: moved,
        error: expect.stringMatching(error),
      });
      expect(state.records.size).toBe(0);
      expect(captureOperationalError).not.toHaveBeenCalled();
    }
  );

  it.each([
    { sourceDraftId: " " },
    { sourceDraftId: "d".repeat(INPUT_LIMITS.identifier + 1) },
    { sourceDraftId: 7 as unknown as string },
    { sourceDraftId: "draft/1" },
    { draftRevision: -1 },
    { draftRevision: 1.5 },
    { draftRevision: 2 ** 31 },
  ])(
    "rejects an unusable draft reference before database access: %o",
    async (reference) => {
      const { state, save } = buildStore();
      state.failLookups = true;

      expect(await save(reference)).toEqual({
        success: false,
        error: "Review the evidence and try again.",
      });
    }
  );
});
