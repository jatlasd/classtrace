import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  createDraftContent,
  DRAFT_LIFETIME_MS,
  type DraftContent,
  type SaveDraftRequest,
} from "@/lib/drafts/draft-content";
import {
  discardDraftForWorkspace,
  listDraftsForWorkspace,
  saveDraftForWorkspace,
} from "@/lib/drafts/evidence-drafts";
import { saveValidatedEvidenceForWorkspace } from "@/lib/evidence/save-validated-evidence";
import { Prisma, PrismaClient } from "@/lib/generated/prisma/client";
import { deleteRosterStudentForWorkspace } from "@/lib/students/delete-roster-student";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

if (!testDatabaseUrl) {
  throw new Error("TEST_DATABASE_URL is required for database integration tests.");
}

const database = new PrismaClient({ adapter: new PrismaPg(testDatabaseUrl) });
const DAY_MS = 86_400_000;

async function createTeacher(name: string) {
  const { workspace } = await database.teacherProfile.create({
    data: {
      clerkUserId: `drafts_${name}`,
      displayName: "Teacher",
      workspace: { create: {} },
    },
    select: { workspace: { select: { id: true } } },
  });
  const workspaceId = workspace!.id;
  const { id: classGroupId } = await database.classGroup.create({
    data: { workspaceId, name: "Reading", nameKey: "reading" },
  });

  async function createStudent(displayName: string) {
    const { id } = await database.rosterStudent.create({
      data: {
        workspaceId,
        classGroupId,
        displayName,
        mentionHandle: `${displayName.toLowerCase()}-${crypto.randomUUID()}`,
      },
    });
    return id;
  }

  return { workspaceId, createStudent };
}

function draftRequest(
  id: string,
  content: Partial<DraftContent> = {},
  request: Partial<SaveDraftRequest> = {}
): SaveDraftRequest {
  return {
    id,
    revision: 0,
    writeId: crypto.randomUUID(),
    ageMs: 0,
    content: {
      ...createDraftContent({
        rawNote: "@Mary explained the first step",
        capturedAt: Date.now(),
        rosterStudentId: null,
        photoId: null,
      }),
      ...content,
    },
    ...request,
  };
}

const findRow = (workspaceId: string, id: string) =>
  database.evidenceDraft.findUnique({
    where: { workspaceId_id: { workspaceId, id } },
  });

function approve(
  workspaceId: string,
  {
    evidenceNote = "Mary explained the first step.",
    ...reference
  }: {
    sourceDraftId: string;
    draftRevision: number;
    rosterStudentId: string;
    evidenceNote?: string;
  }
) {
  return saveValidatedEvidenceForWorkspace({
    workspaceId,
    workspaceCreatedAt: new Date(Date.now() - 2 * DAY_MS),
    input: {
      ...reference,
      evidenceDate: new Date().toISOString().slice(0, 10),
      evidenceDateOffsetMinutes: 0,
      evidenceNote,
      summary: "Mary · reading",
      evidenceType: "Academic check-in",
      tags: [],
    },
  });
}

let teacher: Awaited<ReturnType<typeof createTeacher>>;
let otherTeacher: Awaited<ReturnType<typeof createTeacher>>;
let mary: string;
let workspaceId: string;

beforeAll(async () => {
  teacher = await createTeacher("a");
  otherTeacher = await createTeacher("b");
  workspaceId = teacher.workspaceId;
  mary = await teacher.createStudent("Mary");
});

afterAll(async () => {
  await database.$disconnect();
});

describe("saving drafts", () => {
  it("returns the complete draft to another device", async () => {
    const request = draftRequest(
      "draft_resumed",
      {
        rosterStudentId: mary,
        evidenceNote: "Explained “both” steps 🙂",
        reading: { note: "Explained both steps", tags: "#math" },
        corrections: { topic: "fractions", behavior: "" },
        evidenceDate: "",
        photoId: "photo_1",
      },
      { ageMs: 2 * DAY_MS }
    );
    const saved = await saveDraftForWorkspace(workspaceId, request);
    expect(saved).toMatchObject({ status: "saved", revision: 1 });

    const { drafts } = await listDraftsForWorkspace(workspaceId);
    expect(drafts).toContainEqual(
      expect.objectContaining({
        id: request.id,
        revision: 1,
        writeId: request.writeId,
        content: request.content,
      })
    );
    const [draft] = drafts;
    expect(draft.expiresAt - draft.capturedAt).toBe(DRAFT_LIFETIME_MS);
    expect(Date.now() - draft.capturedAt).toBeGreaterThanOrEqual(2 * DAY_MS);
  });

  it("accepts one of several saves over the same version and returns it to the rest", async () => {
    const id = "draft_raced";
    await saveDraftForWorkspace(workspaceId, draftRequest(id));
    const requests = Array.from({ length: 8 }, (_, index) =>
      draftRequest(id, { evidenceNote: `Version ${index}` }, { revision: 1 })
    );
    const results = await Promise.all(
      requests.map((request) => saveDraftForWorkspace(workspaceId, request))
    );

    const winners = results.filter(({ status }) => status === "saved");
    expect(winners).toEqual([expect.objectContaining({ revision: 2 })]);
    const winner = requests[results.indexOf(winners[0])];
    for (const result of results.filter((other) => other !== winners[0])) {
      expect(result).toMatchObject({
        status: "changed",
        draft: { revision: 2, writeId: winner.writeId, content: winner.content },
      });
    }
  });

  it("creates one draft when its first save is repeated", async () => {
    const request = draftRequest("draft_repeated");
    const results = await Promise.all(
      Array.from({ length: 6 }, () => saveDraftForWorkspace(workspaceId, request))
    );
    expect(results.filter(({ status }) => status === "saved")).toHaveLength(1);
    expect(results.filter(({ status }) => status === "changed")).toHaveLength(5);
    expect(
      await database.evidenceDraft.count({ where: { id: request.id } })
    ).toBe(1);
  });

  it("keeps an unknown student as a choice without linking to them", async () => {
    const outsider = await otherTeacher.createStudent("Jeff");
    const id = "draft_unknown_student";
    await expect(
      saveDraftForWorkspace(
        workspaceId,
        draftRequest(id, { rosterStudentId: outsider })
      )
    ).resolves.toMatchObject({ status: "saved" });

    expect(await findRow(workspaceId, id)).toMatchObject({
      rosterStudentId: null,
      content: { rosterStudentId: outsider },
    });
  });

  it("limits how many drafts can wait at once", async () => {
    const busy = await createTeacher("busy");
    const { content } = draftRequest("unused");
    const capturedAt = new Date();
    await database.evidenceDraft.createMany({
      data: Array.from({ length: INPUT_LIMITS.openDraftsPerWorkspace }, (_, i) => ({
        id: `draft_${i}`,
        workspaceId: busy.workspaceId,
        writeId: "write",
        content,
        capturedAt,
        expiresAt: new Date(capturedAt.getTime() + DRAFT_LIFETIME_MS),
      })),
    });

    await expect(
      saveDraftForWorkspace(busy.workspaceId, draftRequest("one_more"))
    ).resolves.toMatchObject({ status: "rejected" });
    await expect(
      saveDraftForWorkspace(
        busy.workspaceId,
        draftRequest("draft_0", {}, { revision: 1 })
      )
    ).resolves.toMatchObject({ status: "saved" });
  });
});

describe("workspace isolation", () => {
  it("never reads, changes, ends or reveals another teacher's draft", async () => {
    const id = "draft_private";
    await saveDraftForWorkspace(workspaceId, draftRequest(id));
    const before = await findRow(workspaceId, id);
    const stranger = otherTeacher.workspaceId;

    const listing = await listDraftsForWorkspace(stranger);
    expect(JSON.stringify(listing)).not.toContain(id);
    await expect(
      saveDraftForWorkspace(stranger, draftRequest(id, {}, { revision: 1 }))
    ).resolves.toEqual({ status: "ended", as: "expired" });
    await expect(
      discardDraftForWorkspace(stranger, { id, revision: 1 })
    ).resolves.toEqual({ status: "ended", as: "expired" });
    // The same ID in another workspace is simply another draft.
    await expect(
      saveDraftForWorkspace(stranger, draftRequest(id))
    ).resolves.toMatchObject({ status: "saved", revision: 1 });

    expect(await findRow(workspaceId, id)).toEqual(before);
  });
});

describe("ending drafts", () => {
  it("erases a deleted draft and refuses to bring it back", async () => {
    const id = "draft_deleted";
    await saveDraftForWorkspace(
      workspaceId,
      draftRequest(id, { rosterStudentId: mary })
    );
    await expect(
      discardDraftForWorkspace(workspaceId, { id, revision: 1 })
    ).resolves.toEqual({ status: "ended", as: "discarded" });

    expect(await findRow(workspaceId, id)).toMatchObject({
      content: null,
      rosterStudentId: null,
      endedAs: "DISCARDED",
    });
    for (const revision of [0, 1, 2]) {
      await expect(
        saveDraftForWorkspace(workspaceId, draftRequest(id, {}, { revision }))
      ).resolves.toEqual({ status: "ended", as: "discarded" });
    }
    expect((await listDraftsForWorkspace(workspaceId)).ended).toContainEqual({
      id,
      as: "discarded",
    });
  });

  it("blocks a save that arrives after its draft was deleted", async () => {
    const id = "draft_late";
    await discardDraftForWorkspace(workspaceId, { id, revision: 0 });
    await expect(
      saveDraftForWorkspace(workspaceId, draftRequest(id))
    ).resolves.toEqual({ status: "ended", as: "discarded" });
  });

  it("does not delete work the teacher has not seen", async () => {
    const id = "draft_newer";
    await saveDraftForWorkspace(workspaceId, draftRequest(id));
    await saveDraftForWorkspace(
      workspaceId,
      draftRequest(id, { evidenceNote: "Newer." }, { revision: 1 })
    );
    await expect(
      discardDraftForWorkspace(workspaceId, { id, revision: 1 })
    ).resolves.toMatchObject({
      status: "changed",
      draft: { revision: 2, content: { evidenceNote: "Newer." } },
    });
  });

  it("deletes a student's drafts with the student", async () => {
    const jeff = await teacher.createStudent("Jeff");
    await saveDraftForWorkspace(
      workspaceId,
      draftRequest("draft_jeff", { rosterStudentId: jeff })
    );
    await saveDraftForWorkspace(
      workspaceId,
      draftRequest("draft_mary", { rosterStudentId: mary })
    );
    await expect(
      deleteRosterStudentForWorkspace({
        workspaceId,
        input: { studentId: jeff },
      })
    ).resolves.toMatchObject({ success: true });

    expect(await findRow(workspaceId, "draft_jeff")).toMatchObject({
      endedAs: "DISCARDED",
      content: null,
    });
    expect(await findRow(workspaceId, "draft_mary")).toMatchObject({
      endedAs: null,
      rosterStudentId: mary,
    });
  });

  it("also deletes drafts that belong to the student only by name", async () => {
    const other = await createTeacher("names");
    const owen = await teacher.createStudent("Owen");
    const { mentionHandle } = await database.rosterStudent.findUniqueOrThrow({
      where: { id: owen },
    });
    const named = { rawNote: `@${mentionHandle} read aloud` };
    await saveDraftForWorkspace(workspaceId, draftRequest("draft_named", named));
    await saveDraftForWorkspace(
      workspaceId,
      draftRequest("draft_two_names", {
        rawNote: `@${mentionHandle} helped @Tessa`,
      })
    );
    await saveDraftForWorkspace(
      other.workspaceId,
      draftRequest("draft_named", named)
    );

    await deleteRosterStudentForWorkspace({
      workspaceId,
      input: { studentId: owen },
    });

    expect(await findRow(workspaceId, "draft_named")).toMatchObject({
      endedAs: "DISCARDED",
      content: null,
    });
    expect(await findRow(workspaceId, "draft_two_names")).toMatchObject({
      endedAs: null,
    });
    expect(await findRow(other.workspaceId, "draft_named")).toMatchObject({
      endedAs: null,
    });
  });
});

describe("approving drafts", () => {
  it("saves the evidence and ends the draft together", async () => {
    const id = "draft_approved";
    await saveDraftForWorkspace(
      workspaceId,
      draftRequest(id, { rosterStudentId: mary })
    );
    const approval = {
      sourceDraftId: id,
      draftRevision: 1,
      rosterStudentId: mary,
    };
    const first = await approve(workspaceId, approval);
    expect(first).toMatchObject({ success: true });
    expect(await approve(workspaceId, approval)).toEqual(first);
    expect(await findRow(workspaceId, id)).toMatchObject({
      endedAs: "APPROVED",
      content: null,
      rosterStudentId: null,
    });
  });

  it("saves nothing when the draft changed after it was reviewed", async () => {
    const id = "draft_stale_approval";
    await saveDraftForWorkspace(workspaceId, draftRequest(id));
    await saveDraftForWorkspace(
      workspaceId,
      draftRequest(id, { evidenceNote: "Changed." }, { revision: 1 })
    );
    await expect(
      approve(workspaceId, {
        sourceDraftId: id,
        draftRevision: 1,
        rosterStudentId: mary,
      })
    ).resolves.toMatchObject({
      success: false,
      draft: { status: "changed", draft: { revision: 2 } },
    });
    expect(
      await database.evidenceRecord.count({ where: { sourceDraftId: id } })
    ).toBe(0);
    expect(await findRow(workspaceId, id)).toMatchObject({ endedAs: null });
  });

  it("leaves the draft open when the evidence cannot be saved", async () => {
    const id = "draft_archived_student";
    const jeremy = await teacher.createStudent("Jeremy");
    await saveDraftForWorkspace(
      workspaceId,
      draftRequest(id, { rosterStudentId: jeremy })
    );
    await database.rosterStudent.update({
      where: { id: jeremy },
      data: { archivedAt: new Date() },
    });
    await expect(
      approve(workspaceId, {
        sourceDraftId: id,
        draftRevision: 1,
        rosterStudentId: jeremy,
      })
    ).resolves.toMatchObject({ success: false });
    expect(await findRow(workspaceId, id)).toMatchObject({
      endedAs: null,
      revision: 1,
    });
  });

  it("gives one winner when two devices approve different versions", async () => {
    const id = "draft_two_approvals";
    await saveDraftForWorkspace(workspaceId, draftRequest(id));
    const approval = {
      sourceDraftId: id,
      draftRevision: 1,
      rosterStudentId: mary,
    };
    const results = await Promise.all([
      approve(workspaceId, { ...approval, evidenceNote: "From the phone." }),
      approve(workspaceId, { ...approval, evidenceNote: "From the laptop." }),
    ]);
    expect(results.filter(({ success }) => success)).toHaveLength(1);
    expect(results.find(({ success }) => !success)).toMatchObject({
      draft: { status: "ended", as: "approved" },
    });
    expect(
      await database.evidenceRecord.count({ where: { sourceDraftId: id } })
    ).toBe(1);
  });

  it("gives one winner when an edit and an approval race", async () => {
    for (let round = 0; round < 10; round += 1) {
      const id = `draft_edit_race_${round}`;
      await saveDraftForWorkspace(workspaceId, draftRequest(id));
      const [saved, approved] = await Promise.all([
        saveDraftForWorkspace(
          workspaceId,
          draftRequest(id, { evidenceNote: "Edited." }, { revision: 1 })
        ),
        approve(workspaceId, {
          sourceDraftId: id,
          draftRevision: 1,
          rosterStudentId: mary,
        }),
      ]);
      const evidence = await database.evidenceRecord.count({
        where: { sourceDraftId: id },
      });
      expect(evidence).toBe(approved.success ? 1 : 0);
      expect(saved.status).toBe(approved.success ? "ended" : "saved");
    }
  });
});

describe("expiring drafts", () => {
  const later = () => new Date(Date.now() + DRAFT_LIFETIME_MS + 1);

  it("stops every use of a draft at seven days, then deletes it", async () => {
    const id = "draft_expiring";
    await saveDraftForWorkspace(workspaceId, draftRequest(id));
    const now = later();
    const expired = { status: "ended", as: "expired" };
    await expect(
      saveDraftForWorkspace(
        workspaceId,
        draftRequest(id, {}, { revision: 1 }),
        now
      )
    ).resolves.toEqual(expired);
    await expect(
      discardDraftForWorkspace(workspaceId, { id, revision: 1 }, now)
    ).resolves.toEqual(expired);

    // Any teacher's visit clears it, so an unused account keeps nothing.
    expect(await findRow(workspaceId, id)).not.toBeNull();
    await listDraftsForWorkspace(otherTeacher.workspaceId, now);
    expect(await database.evidenceDraft.count()).toBe(0);
  });

  it("does not extend a draft when it is edited", async () => {
    const id = "draft_edited";
    await saveDraftForWorkspace(
      workspaceId,
      draftRequest(id, {}, { ageMs: 6 * DAY_MS })
    );
    const created = await findRow(workspaceId, id);
    const saved = await saveDraftForWorkspace(
      workspaceId,
      draftRequest(id, { evidenceNote: "Edited." }, { revision: 1 })
    );
    expect(saved).toMatchObject({ expiresAt: created?.expiresAt.getTime() });
  });

  it.each([DRAFT_LIFETIME_MS, Number.MAX_VALUE])(
    "does not accept a capture that is already too old",
    async (ageMs) => {
      await expect(
        saveDraftForWorkspace(workspaceId, draftRequest("draft_old", {}, { ageMs }))
      ).resolves.toEqual({ status: "ended", as: "expired" });
    }
  );
});

describe("database rules", () => {
  const capturedAt = new Date();
  const row = {
    id: "draft_rules",
    writeId: "write",
    content: {},
    capturedAt,
    expiresAt: new Date(capturedAt.getTime() + DRAFT_LIFETIME_MS),
  };

  it.each([
    ["a longer life", { expiresAt: new Date(capturedAt.getTime() + 8 * DAY_MS) }],
    ["an open draft without content", { content: Prisma.DbNull }],
    ["an ended draft with content", { endedAs: "APPROVED" as const }],
  ])("refuse %s", async (_label, change) => {
    await expect(
      database.evidenceDraft.create({ data: { ...row, workspaceId, ...change } })
    ).rejects.toThrow();
  });

  it("refuse a student from another workspace", async () => {
    await expect(
      database.evidenceDraft.create({
        data: {
          ...row,
          workspaceId: otherTeacher.workspaceId,
          rosterStudentId: mary,
        },
      })
    ).rejects.toMatchObject({ code: "P2003" });
  });

  it("delete drafts with their workspace", async () => {
    const leaving = await createTeacher("leaving");
    await saveDraftForWorkspace(leaving.workspaceId, draftRequest("draft_gone"));
    await database.workspace.delete({ where: { id: leaving.workspaceId } });
    expect(await findRow(leaving.workspaceId, "draft_gone")).toBeNull();
  });
});
