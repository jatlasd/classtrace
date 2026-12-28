import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  DRAFT_LIFETIME_MS,
  type SealedSaveRequest,
} from "@/lib/drafts/draft-sync";
import {
  discardDraftForWorkspace,
  listDraftsForWorkspace,
  readDraftPhotoForWorkspace,
  replaceDraftKeyForWorkspace,
  saveDraftForWorkspace,
  saveDraftPhotoForWorkspace,
} from "@/lib/drafts/evidence-drafts";
import {
  isSealedDraft,
  isSealedPhoto,
  type SealedDraft,
  type SealedPhoto,
} from "@/lib/drafts/sealed-form";
import { saveValidatedEvidenceForWorkspace } from "@/lib/evidence/save-validated-evidence";
import { PrismaClient, type Prisma } from "@/lib/generated/prisma/client";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

if (!testDatabaseUrl) {
  throw new Error("TEST_DATABASE_URL is required for database integration tests.");
}

const database = new PrismaClient({ adapter: new PrismaPg(testDatabaseUrl) });
const DAY_MS = 86_400_000;
const KEY = "key_1";

async function createTeacher(name: string, draftKeyId: string | null = KEY) {
  const { workspace } = await database.teacherProfile.create({
    data: {
      clerkUserId: `drafts_${name}`,
      displayName: "Teacher",
      workspace: { create: { draftKeyId } },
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

/** Shaped like a sealed draft. The server must work without knowing more. */
function sealed(text = "first version"): SealedDraft {
  const content = `v1.${Buffer.from(text.padEnd(2_076)).toString("base64url")}`;
  if (!isSealedDraft(content)) throw new Error("Not the sealed form.");
  return content;
}

function sealedPhoto(fill = 2): SealedPhoto {
  const bytes = new Uint8Array(64).fill(fill);
  bytes[0] = 1;
  if (!isSealedPhoto(bytes)) throw new Error("Not the sealed form.");
  return bytes;
}

function draftRequest(
  id: string,
  request: Partial<SealedSaveRequest> = {}
): SealedSaveRequest {
  return {
    id,
    revision: 0,
    writeId: crypto.randomUUID(),
    ageMs: 0,
    keyId: KEY,
    photoId: null,
    content: sealed(),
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
    versionId?: string;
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
  it("returns the same sealed draft to another device", async () => {
    const request = draftRequest("draft_resumed", { ageMs: 2 * DAY_MS });
    const saved = await saveDraftForWorkspace(workspaceId, request);
    expect(saved).toMatchObject({ status: "saved", revision: 1 });

    const { keyId, drafts } = await listDraftsForWorkspace(workspaceId);
    expect(keyId).toBe(KEY);
    const [draft] = drafts;
    expect(draft).toEqual({
      id: request.id,
      revision: 1,
      writeId: request.writeId,
      capturedAt: expect.any(Number),
      expiresAt: draft.capturedAt + DRAFT_LIFETIME_MS,
      content: request.content,
    });
    expect(Date.now() - draft.capturedAt).toBeGreaterThanOrEqual(2 * DAY_MS);
  });

  it("accepts one of several saves over the same version and returns it to the rest", async () => {
    const id = "draft_raced";
    await saveDraftForWorkspace(workspaceId, draftRequest(id));
    const requests = Array.from({ length: 8 }, (_, index) =>
      draftRequest(id, { content: sealed(`Version ${index}`), revision: 1 })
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

  it("limits how many drafts can wait at once", async () => {
    const busy = await createTeacher("busy");
    const capturedAt = new Date();
    await database.evidenceDraft.createMany({
      data: Array.from({ length: INPUT_LIMITS.openDraftsPerWorkspace - 1 }, (_, i) => ({
        id: `draft_${i}`,
        workspaceId: busy.workspaceId,
        writeId: "write",
        keyId: KEY,
        sealedDraft: sealed(),
        capturedAt,
        expiresAt: new Date(capturedAt.getTime() + DRAFT_LIFETIME_MS),
      })),
    });

    const competing = await Promise.all(
      ["phone", "laptop"].map((id) => saveDraftForWorkspace(busy.workspaceId, draftRequest(id)))
    );
    expect(competing.map(({ status }) => status).sort()).toEqual(["rejected", "saved"]);
    await expect(
      saveDraftForWorkspace(busy.workspaceId, draftRequest("one_more"))
    ).resolves.toMatchObject({ status: "rejected" });
    await expect(
      saveDraftForWorkspace(
        busy.workspaceId,
        draftRequest("draft_0", { revision: 1 })
      )
    ).resolves.toMatchObject({ status: "saved" });
  });
});

describe("draft photos", () => {
  const photoId = "photo_1";

  async function draftWithPhoto(id: string) {
    await saveDraftForWorkspace(workspaceId, draftRequest(id, { photoId }));
    const reference = { draftId: id, photoId };
    await expect(
      saveDraftPhotoForWorkspace(workspaceId, reference, sealedPhoto())
    ).resolves.toEqual({ status: "saved" });
    return reference;
  }

  it("come back to the teacher's other devices unchanged", async () => {
    const reference = await draftWithPhoto("draft_photo");
    const { photoIds, drafts } = await listDraftsForWorkspace(workspaceId);
    expect(photoIds).toEqual([photoId]);
    expect(JSON.stringify(drafts)).not.toContain("sealedPhoto");
    expect(await readDraftPhotoForWorkspace(workspaceId, reference)).toEqual(
      sealedPhoto()
    );
  });

  it("stay through an edit, and go when the draft has another photo", async () => {
    const reference = await draftWithPhoto("draft_retake");
    const edit = draftRequest("draft_retake", { photoId, revision: 1 });
    await saveDraftForWorkspace(workspaceId, edit);
    expect(await readDraftPhotoForWorkspace(workspaceId, reference)).toEqual(
      sealedPhoto()
    );

    await saveDraftForWorkspace(
      workspaceId,
      draftRequest("draft_retake", { photoId: "photo_2", revision: 2 })
    );
    expect(await findRow(workspaceId, "draft_retake")).toMatchObject({
      revision: 3,
      photoId: "photo_2",
      sealedPhoto: null,
    });
    await expect(
      saveDraftPhotoForWorkspace(workspaceId, reference, sealedPhoto(3))
    ).resolves.toEqual({ status: "not_wanted" });
  });

  it("are erased with the draft, and a late one is not kept", async () => {
    const reference = await draftWithPhoto("draft_ended");
    await discardDraftForWorkspace(workspaceId, { id: "draft_ended", revision: 1 });
    expect(await readDraftPhotoForWorkspace(workspaceId, reference)).toBeNull();
    await expect(
      saveDraftPhotoForWorkspace(workspaceId, reference, sealedPhoto())
    ).resolves.toEqual({ status: "not_wanted" });
    expect(await findRow(workspaceId, "draft_ended")).toMatchObject({
      photoId: null,
      sealedPhoto: null,
    });
  });

  it("cannot be read or replaced from another workspace", async () => {
    const reference = await draftWithPhoto("draft_private_photo");
    const stranger = otherTeacher.workspaceId;
    expect(await readDraftPhotoForWorkspace(stranger, reference)).toBeNull();
    await expect(
      saveDraftPhotoForWorkspace(stranger, reference, sealedPhoto(9))
    ).resolves.toEqual({ status: "not_wanted" });
    expect(await readDraftPhotoForWorkspace(workspaceId, reference)).toEqual(
      sealedPhoto()
    );
  });

  it("cannot be read once the draft has expired", async () => {
    const reference = await draftWithPhoto("draft_photo_expired");
    const later = new Date(Date.now() + DRAFT_LIFETIME_MS + 1);
    expect(
      await readDraftPhotoForWorkspace(workspaceId, reference, later)
    ).toBeNull();
  });

  it("are limited in number", async () => {
    const busy = await createTeacher("busy_photos");
    const capturedAt = new Date();
    await database.evidenceDraft.createMany({
      data: Array.from({ length: INPUT_LIMITS.draftPhotosPerWorkspace - 1 }, (_, index) => ({
        id: `draft_${index}`,
        workspaceId: busy.workspaceId,
        writeId: "write",
        keyId: KEY,
        sealedDraft: sealed(),
        photoId: `photo_${index}`,
        sealedPhoto: sealedPhoto(),
        capturedAt,
        expiresAt: new Date(capturedAt.getTime() + DRAFT_LIFETIME_MS),
      })),
    });
    const competing = await Promise.all(["phone", "laptop"].map(async (draftId) => {
      await saveDraftForWorkspace(busy.workspaceId, draftRequest(draftId, { photoId }));
      return saveDraftPhotoForWorkspace(busy.workspaceId, { draftId, photoId }, sealedPhoto());
    }));
    expect(competing.map(({ status }) => status).sort()).toEqual(["rejected", "saved"]);
    await saveDraftForWorkspace(
      busy.workspaceId,
      draftRequest("one_more", { photoId })
    );
    await expect(
      saveDraftPhotoForWorkspace(
        busy.workspaceId,
        { draftId: "one_more", photoId },
        sealedPhoto()
      )
    ).resolves.toMatchObject({ status: "rejected" });
    // Sending one again, after a lost reply, is not one more.
    await expect(
      saveDraftPhotoForWorkspace(
        busy.workspaceId,
        { draftId: "draft_0", photoId: "photo_0" },
        sealedPhoto()
      )
    ).resolves.toEqual({ status: "saved" });
  });
});

describe("the draft code", () => {
  it("is named by the first device and shared by the rest", async () => {
    const { workspaceId } = await createTeacher("first_code", null);
    expect(await listDraftsForWorkspace(workspaceId)).toMatchObject({
      keyId: null,
    });
    const claims = await Promise.all(
      ["key_phone", "key_laptop", "key_tablet"].map((to) =>
        replaceDraftKeyForWorkspace(workspaceId, {
          from: null,
          to,
          deleteDrafts: false,
        })
      )
    );
    expect(new Set(claims.map(({ keyId }) => keyId)).size).toBe(1);
    const [{ keyId }] = claims;

    await expect(
      saveDraftForWorkspace(workspaceId, draftRequest("draft_1", { keyId: "other" }))
    ).resolves.toEqual({ status: "other_key", keyId });
    await expect(
      saveDraftForWorkspace(
        workspaceId,
        draftRequest("draft_1", { keyId: keyId! })
      )
    ).resolves.toMatchObject({ status: "saved" });
  });

  it("cannot be changed on an open draft by an edit", async () => {
    const id = "draft_rekeyed";
    await saveDraftForWorkspace(workspaceId, draftRequest(id));
    await expect(
      saveDraftForWorkspace(
        workspaceId,
        draftRequest(id, { revision: 1, keyId: "other" })
      )
    ).resolves.toEqual({ status: "other_key", keyId: KEY });
    expect(await findRow(workspaceId, id)).toMatchObject({
      revision: 1,
      keyId: KEY,
    });
  });

  it("erases only this teacher's open drafts when it is replaced", async () => {
    const lost = await createTeacher("lost_code");
    for (const owner of [lost.workspaceId, otherTeacher.workspaceId]) {
      await saveDraftForWorkspace(owner, draftRequest("draft_locked"));
    }
    await expect(
      replaceDraftKeyForWorkspace(lost.workspaceId, {
        from: KEY,
        to: "key_2",
        deleteDrafts: true,
      })
    ).resolves.toEqual({ keyId: "key_2" });

    expect(await findRow(lost.workspaceId, "draft_locked")).toMatchObject({
      endedAs: "DISCARDED",
      sealedDraft: null,
      keyId: null,
    });
    expect(
      await findRow(otherTeacher.workspaceId, "draft_locked")
    ).toMatchObject({ endedAs: null, keyId: KEY });

    // A second device replacing the same old code is told about the new one.
    await expect(
      replaceDraftKeyForWorkspace(lost.workspaceId, {
        from: KEY,
        to: "key_3",
        deleteDrafts: true,
      })
    ).resolves.toEqual({ keyId: "key_2" });
  });

  it("is replaced without deleting only when no open draft needs it", async () => {
    const { workspaceId } = await createTeacher("new_code");
    const replace = () =>
      replaceDraftKeyForWorkspace(workspaceId, {
        from: KEY,
        to: "key_2",
        deleteDrafts: false,
      });
    await saveDraftForWorkspace(workspaceId, draftRequest("draft_waiting"));
    await expect(replace()).resolves.toEqual({ keyId: KEY });
    expect(await findRow(workspaceId, "draft_waiting")).toMatchObject({
      endedAs: null,
      keyId: KEY,
      sealedDraft: expect.any(String),
    });

    await discardDraftForWorkspace(workspaceId, {
      id: "draft_waiting",
      revision: 1,
    });
    await expect(replace()).resolves.toEqual({ keyId: "key_2" });
  });

  it("is never replaced under a draft that is being saved", async () => {
    for (let round = 0; round < 10; round += 1) {
      const { workspaceId } = await createTeacher(`keep_race_${round}`);
      const [saved, replaced] = await Promise.all([
        saveDraftForWorkspace(workspaceId, draftRequest("draft_raced")),
        replaceDraftKeyForWorkspace(workspaceId, {
          from: KEY,
          to: "key_2",
          deleteDrafts: false,
        }),
      ]);
      // One of them wins, and a draft that was saved is never erased.
      expect([saved.status, replaced.keyId]).toEqual(
        replaced.keyId === KEY ? ["saved", KEY] : ["other_key", "key_2"]
      );
    }
  });

  it("never leaves an open draft under an old code when a save races it", async () => {
    for (let round = 0; round < 10; round += 1) {
      const { workspaceId } = await createTeacher(`race_${round}`);
      const [saved] = await Promise.allSettled([
        saveDraftForWorkspace(workspaceId, draftRequest("draft_raced")),
        replaceDraftKeyForWorkspace(workspaceId, {
          from: KEY,
          to: "key_2",
          deleteDrafts: true,
        }),
      ]);
      expect(saved.status).toBe("fulfilled");
      const { keyId, drafts } = await listDraftsForWorkspace(workspaceId);
      const row = await findRow(workspaceId, "draft_raced");
      expect(drafts.length === 0 || row?.keyId === keyId).toBe(true);
    }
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
      saveDraftForWorkspace(stranger, draftRequest(id, { revision: 1 }))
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
    await saveDraftForWorkspace(workspaceId, draftRequest(id));
    await expect(
      discardDraftForWorkspace(workspaceId, { id, revision: 1 })
    ).resolves.toEqual({ status: "ended", as: "discarded" });

    expect(await findRow(workspaceId, id)).toMatchObject({
      sealedDraft: null,
      keyId: null,
      endedAs: "DISCARDED",
    });
    for (const revision of [0, 1, 2]) {
      await expect(
        saveDraftForWorkspace(workspaceId, draftRequest(id, { revision }))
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
      draftRequest(id, { content: sealed("newer"), revision: 1 })
    );
    await expect(
      discardDraftForWorkspace(workspaceId, { id, revision: 1 })
    ).resolves.toMatchObject({
      status: "changed",
      draft: { revision: 2, content: sealed("newer") },
    });
  });
});

describe("approving drafts", () => {
  it("saves the evidence and ends the draft together", async () => {
    const id = "draft_approved";
    await saveDraftForWorkspace(workspaceId, draftRequest(id));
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
      sealedDraft: null,
      keyId: null,
    });
  });

  it("saves nothing when the draft changed after it was reviewed", async () => {
    const id = "draft_stale_approval";
    await saveDraftForWorkspace(workspaceId, draftRequest(id));
    await saveDraftForWorkspace(
      workspaceId,
      draftRequest(id, { content: sealed("changed"), revision: 1 })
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
    await saveDraftForWorkspace(workspaceId, draftRequest(id));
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

  it("saves a capture only once across independent conflict rows", async () => {
    const sourceDraftId = "capture_root";
    const versionId = "capture_copy";
    for (const id of [sourceDraftId, versionId]) {
      await saveDraftForWorkspace(workspaceId, draftRequest(id));
    }
    const original = { sourceDraftId, draftRevision: 1, rosterStudentId: mary };
    const inputs = [original, { ...original, versionId }];
    const results = await Promise.all(inputs.map((input) => approve(workspaceId, input)));
    const winner = results.findIndex((result) => result.success);
    expect(winner).toBeGreaterThanOrEqual(0);
    expect(results[1 - winner]).toMatchObject({
      success: false,
      otherVersionSaved: true,
      error: expect.stringContaining("Another version"),
    });
    expect((await approve(workspaceId, inputs[winner])).success).toBe(true);
    expect(await findRow(workspaceId, winner ? sourceDraftId : versionId))
      .toMatchObject({ endedAs: null, sealedDraft: expect.any(String) });
    expect(await database.evidenceRecord.count({ where: { workspaceId, sourceDraftId } })).toBe(1);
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
          draftRequest(id, { content: sealed("edited"), revision: 1 })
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
        draftRequest(id, { revision: 1 }),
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
      draftRequest(id, { ageMs: 6 * DAY_MS })
    );
    const created = await findRow(workspaceId, id);
    const saved = await saveDraftForWorkspace(
      workspaceId,
      draftRequest(id, { content: sealed("edited"), revision: 1 })
    );
    expect(saved).toMatchObject({ expiresAt: created?.expiresAt.getTime() });
  });

  it.each([DRAFT_LIFETIME_MS, Number.MAX_VALUE])(
    "does not accept a capture that is already too old",
    async (ageMs) => {
      await expect(
        saveDraftForWorkspace(workspaceId, draftRequest("draft_old", { ageMs }))
      ).resolves.toEqual({ status: "ended", as: "expired" });
    }
  );
});

describe("database rules", () => {
  const capturedAt = new Date();
  const row = {
    id: "draft_rules",
    writeId: "write",
    keyId: KEY,
    sealedDraft: sealed(),
    capturedAt,
    expiresAt: new Date(capturedAt.getTime() + DRAFT_LIFETIME_MS),
  };
  const photoBytes = (first: number) => new Uint8Array([first, 2, 3]);
  const insert = (change: Partial<Prisma.EvidenceDraftUncheckedCreateInput>) =>
    database.evidenceDraft.create({ data: { ...row, workspaceId, ...change } });

  it.each([
    ["a longer life", { expiresAt: new Date(capturedAt.getTime() + 8 * DAY_MS) }],
    ["an open draft without content", { sealedDraft: null }],
    ["an open draft without a key", { keyId: null }],
    ["a readable note", { sealedDraft: "@Mary solved it" }],
    ["a readable draft", { sealedDraft: JSON.stringify({ rawNote: "Mary" }) }],
    ["a readable photo", { photoId: "photo_1", sealedPhoto: photoBytes(0xff) }],
    ["a photo without its name", { sealedPhoto: photoBytes(1) }],
    ["an ended draft with content", { endedAs: "APPROVED" as const }],
    [
      "an ended draft with a photo",
      {
        endedAs: "APPROVED" as const,
        keyId: null,
        sealedDraft: null,
        photoId: "photo_1",
        sealedPhoto: photoBytes(1),
      },
    ],
  ])("refuse %s", async (_label, change) => {
    await expect(insert(change)).rejects.toThrow(/check constraint|23514/i);
  });

  it("accept a sealed draft and photo", async () => {
    await expect(
      insert({ photoId: "photo_1", sealedPhoto: photoBytes(1) })
    ).resolves.toMatchObject({ id: "draft_rules" });
  });

  it("delete drafts with their workspace", async () => {
    const leaving = await createTeacher("leaving");
    await saveDraftForWorkspace(leaving.workspaceId, draftRequest("draft_gone"));
    await database.workspace.delete({ where: { id: leaving.workspaceId } });
    expect(await findRow(leaving.workspaceId, "draft_gone")).toBeNull();
  });
});
