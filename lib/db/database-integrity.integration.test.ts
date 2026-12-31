import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { PrismaPg } from "@prisma/adapter-pg";
import sharp from "sharp";
import { CURRENT_BETA_AGREEMENT } from "@/lib/beta-agreement/beta-agreement-versions";
import { readWorkspaceExport } from "@/lib/export/workspace-export";
import { workspaceFiles } from "@/lib/export/workspace-files";
import { PrismaClient } from "@/lib/generated/prisma/client";
import { archiveClassGroupForWorkspace } from "@/lib/classes/class-groups";
import { deleteEvidenceForWorkspace } from "@/lib/evidence/delete-evidence";
import { saveValidatedEvidenceForWorkspace } from "@/lib/evidence/save-validated-evidence";
import {
  ActiveClassChangedError,
  writeWithActiveClass,
} from "@/lib/students/active-class-transaction";
import { createRosterStudentForWorkspace } from "@/lib/students/roster-students";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

if (!testDatabaseUrl) {
  throw new Error("TEST_DATABASE_URL is required for database integration tests.");
}

const database = new PrismaClient({ adapter: new PrismaPg(testDatabaseUrl) });

type Fixture = Awaited<ReturnType<typeof createFixture>>;
let fixture: Fixture;

async function createFixture() {
  const teacherA = await database.teacherProfile.create({
    data: { clerkUserId: "integration_teacher_a", displayName: "Teacher A" },
  });
  const teacherB = await database.teacherProfile.create({
    data: { clerkUserId: "integration_teacher_b", displayName: "Teacher B" },
  });
  const workspaceA = await database.workspace.create({
    data: { teacherProfileId: teacherA.id },
  });
  const workspaceB = await database.workspace.create({
    data: { teacherProfileId: teacherB.id },
  });
  const classA = await database.classGroup.create({
    data: { workspaceId: workspaceA.id, name: "Reading", nameKey: "reading" },
  });
  const classB = await database.classGroup.create({
    data: { workspaceId: workspaceB.id, name: "Math", nameKey: "math" },
  });
  const studentA = await database.rosterStudent.create({
    data: {
      workspaceId: workspaceA.id,
      classGroupId: classA.id,
      displayName: "Mary",
      mentionHandle: "mary",
    },
  });

  return { workspaceA, workspaceB, classA, classB, studentA };
}

beforeAll(async () => {
  fixture = await createFixture();
});

afterAll(async () => {
  await database.$disconnect();
});

describe("database ownership constraints", () => {
  it("uses the Explore Evidence sort and tag indexes on representative data", async () => {
    await database.evidenceRecord.createMany({
      data: Array.from({ length: 600 }, (_, index) => ({
        workspaceId: fixture.workspaceA.id,
        rosterStudentId: fixture.studentA.id,
        classGroupId: fixture.classA.id,
        evidenceDate: new Date(Date.UTC(2026, 4, 1 + (index % 28), 16)),
        evidenceNote: `Reviewed integration evidence ${index + 1}`,
        summary: `Mary · reading · ${index + 1}`,
        evidenceType: "Academic check-in",
        tags: index % 20 === 0 ? ["reading", "independent"] : ["writing"],
        validatedAt: new Date(Date.UTC(2026, 5, 1, 16, index)),
      })),
    });
    await database.$executeRaw`ANALYZE "EvidenceRecord"`;

    const plans = await database.$transaction(async (transaction) => {
      await transaction.$executeRaw`SET LOCAL enable_seqscan = off`;
      const sortPlan = await transaction.$queryRaw`
        EXPLAIN (FORMAT JSON)
        SELECT evidence.id
        FROM "EvidenceRecord" evidence
        WHERE evidence."workspaceId" = ${fixture.workspaceA.id}
        ORDER BY evidence."evidenceDate" DESC, evidence."createdAt" DESC
        LIMIT 25
      `;
      await transaction.$executeRaw`SET LOCAL enable_indexscan = off`;
      const tagPlan = await transaction.$queryRaw`
        EXPLAIN (FORMAT JSON)
        SELECT count(*)
        FROM "EvidenceRecord" evidence
        WHERE evidence."workspaceId" = ${fixture.workspaceA.id}
          AND evidence.tags @> ARRAY['reading']::text[]
      `;
      return { sortPlan, tagPlan };
    });

    expect(JSON.stringify(plans.sortPlan)).toContain(
      "EvidenceRecord_workspace_evidence_sort_idx"
    );
    expect(JSON.stringify(plans.tagPlan)).toContain(
      "EvidenceRecord_tags_gin_idx"
    );
  });

  it("rejects cross-workspace roster and evidence relationships", async () => {
    await expect(
      database.rosterStudent.create({
        data: {
          workspaceId: fixture.workspaceA.id,
          classGroupId: fixture.classB.id,
          displayName: "Jeremy",
          mentionHandle: "jeremy",
        },
      })
    ).rejects.toMatchObject({ code: "P2003" });

    await expect(
      database.evidenceRecord.create({
        data: {
          workspaceId: fixture.workspaceB.id,
          rosterStudentId: fixture.studentA.id,
          classGroupId: fixture.classB.id,
          evidenceNote: "Teacher-reviewed evidence.",
          summary: "Mary - reading",
          evidenceType: "Academic check-in",
          validatedAt: new Date(),
        },
      })
    ).rejects.toMatchObject({ code: "P2003" });

    await expect(
      database.evidenceRecord.create({
        data: {
          workspaceId: fixture.workspaceA.id,
          rosterStudentId: fixture.studentA.id,
          classGroupId: fixture.classB.id,
          evidenceNote: "Teacher-reviewed evidence.",
          summary: "Mary - reading",
          evidenceType: "Academic check-in",
          validatedAt: new Date(),
        },
      })
    ).rejects.toMatchObject({ code: "P2003" });
  });

  it("preserves cascade and class nulling behavior", async () => {
    const classForDelete = await database.classGroup.create({
      data: {
        workspaceId: fixture.workspaceA.id,
        name: "Writing",
        nameKey: "writing",
      },
    });
    const studentForDelete = await database.rosterStudent.create({
      data: {
        workspaceId: fixture.workspaceA.id,
        classGroupId: classForDelete.id,
        displayName: "Stacy",
        mentionHandle: "stacy",
      },
    });
    const evidence = await database.evidenceRecord.create({
      data: {
        workspaceId: fixture.workspaceA.id,
        rosterStudentId: studentForDelete.id,
        classGroupId: classForDelete.id,
        evidenceNote: "Teacher-reviewed evidence.",
        summary: "Stacy - writing",
        evidenceType: "Academic check-in",
        validatedAt: new Date(),
      },
    });
    await expect(
      database.evidencePhoto.create({
        data: {
          workspaceId: fixture.workspaceB.id,
          evidenceRecordId: evidence.id,
          imageData: new Uint8Array([1]),
          contentType: "image/webp",
          byteSize: 1,
          width: 1,
          height: 1,
        },
      })
    ).rejects.toMatchObject({ code: "P2003" });
    const photo = await database.evidencePhoto.create({
      data: {
        workspaceId: fixture.workspaceA.id,
        evidenceRecordId: evidence.id,
        imageData: new Uint8Array([1, 2, 3]),
        contentType: "image/webp",
        byteSize: 3,
        width: 1,
        height: 1,
      },
    });
    await database.classGroup.delete({ where: { id: classForDelete.id } });
    expect(
      await database.rosterStudent.findUnique({
        where: { id: studentForDelete.id },
        select: { workspaceId: true, classGroupId: true },
      })
    ).toEqual({ workspaceId: fixture.workspaceA.id, classGroupId: null });
    expect(
      await database.evidenceRecord.findUnique({
        where: { id: evidence.id },
        select: { workspaceId: true, classGroupId: true },
      })
    ).toEqual({ workspaceId: fixture.workspaceA.id, classGroupId: null });
    await expect(
      database.evidencePhoto.findUnique({ where: { id: photo.id } })
    ).resolves.not.toBeNull();

    await database.rosterStudent.delete({ where: { id: studentForDelete.id } });
    expect(
      await database.evidenceRecord.findUnique({ where: { id: evidence.id } })
    ).toBeNull();
    await expect(
      database.evidencePhoto.findUnique({ where: { id: photo.id } })
    ).resolves.toBeNull();
  });

  it("cascades whole-account data while preserving standalone operator audit rows", async () => {
    const teacher = await database.teacherProfile.create({
      data: { clerkUserId: "integration_delete_target", displayName: "Teacher" },
    });
    const workspace = await database.workspace.create({
      data: { teacherProfileId: teacher.id },
    });
    const classGroup = await database.classGroup.create({
      data: {
        workspaceId: workspace.id,
        name: "Intervention",
        nameKey: "intervention",
      },
    });
    const student = await database.rosterStudent.create({
      data: {
        workspaceId: workspace.id,
        classGroupId: classGroup.id,
        displayName: "Jeff",
        mentionHandle: "jeff-delete-target",
      },
    });
    const evidence = await database.evidenceRecord.create({
      data: {
        workspaceId: workspace.id,
        rosterStudentId: student.id,
        classGroupId: classGroup.id,
        evidenceNote: "Teacher-reviewed evidence.",
        summary: "Jeff - intervention",
        evidenceType: "Academic check-in",
        validatedAt: new Date(),
      },
    });
    const evidencePhoto = await database.evidencePhoto.create({
      data: {
        workspaceId: workspace.id,
        evidenceRecordId: evidence.id,
        imageData: new Uint8Array([4, 5, 6]),
        contentType: "image/webp",
        byteSize: 3,
        width: 1,
        height: 1,
      },
    });
    const acceptance = await database.betaAgreementAcceptance.create({
      data: {
        teacherProfileId: teacher.id,
        agreementVersion: "2026-07-27",
        termsVersion: "2026-07-14",
        privacyVersion: "2026-07-14",
        appRelease: "integration-release",
      },
    });
    const audit = await database.operatorActionAudit.create({
      data: {
        operatorClerkUserId: "integration_operator",
        targetClerkUserId: "integration_delete_target",
        action: "WORKSPACE_DATA_DELETE",
        outcome: "SUCCEEDED",
        classGroupCount: 1,
        rosterStudentCount: 1,
        evidenceRecordCount: 1,
        completedAt: new Date(),
      },
    });

    await database.teacherProfile.delete({ where: { id: teacher.id } });

    await expect(
      database.workspace.findUnique({ where: { id: workspace.id } })
    ).resolves.toBeNull();
    await expect(
      database.classGroup.findUnique({ where: { id: classGroup.id } })
    ).resolves.toBeNull();
    await expect(
      database.rosterStudent.findUnique({ where: { id: student.id } })
    ).resolves.toBeNull();
    await expect(
      database.evidenceRecord.findUnique({ where: { id: evidence.id } })
    ).resolves.toBeNull();
    await expect(
      database.evidencePhoto.findUnique({ where: { id: evidencePhoto.id } })
    ).resolves.toBeNull();
    await expect(
      database.betaAgreementAcceptance.findUnique({
        where: {
          teacherProfileId_agreementVersion: {
            teacherProfileId: acceptance.teacherProfileId,
            agreementVersion: acceptance.agreementVersion,
          },
        },
      })
    ).resolves.toBeNull();
    await expect(
      database.operatorActionAudit.findUnique({ where: { id: audit.id } })
    ).resolves.toMatchObject({
      targetClerkUserId: "integration_delete_target",
      classGroupCount: 1,
      rosterStudentCount: 1,
      evidenceRecordCount: 1,
    });
  });

  it("stores one beta acceptance per teacher and agreement version", async () => {
    const teacher = await database.teacherProfile.create({
      data: {
        clerkUserId: "integration_beta_versions",
        displayName: "Teacher",
      },
    });

    await database.betaAgreementAcceptance.createMany({
      data: [
        {
          teacherProfileId: teacher.id,
          agreementVersion: "2026-07-27",
          termsVersion: "2026-07-14",
          privacyVersion: "2026-07-14",
          appRelease: "release-1",
        },
        {
          teacherProfileId: teacher.id,
          agreementVersion: "2026-08-15",
          termsVersion: "2026-08-15",
          privacyVersion: "2026-07-14",
          appRelease: "release-2",
        },
      ],
    });

    await expect(
      database.betaAgreementAcceptance.count({
        where: { teacherProfileId: teacher.id },
      })
    ).resolves.toBe(2);

    await expect(
      database.betaAgreementAcceptance.create({
        data: {
          teacherProfileId: teacher.id,
          agreementVersion: "2026-07-27",
          termsVersion: "changed",
          privacyVersion: "changed",
          appRelease: "release-3",
        },
      })
    ).rejects.toMatchObject({ code: "P2002" });
  });

  it("does not commit an active student into an archived class", async () => {
    const classGroup = await database.classGroup.create({
      data: {
        workspaceId: fixture.workspaceA.id,
        name: "Science",
        nameKey: "science",
      },
    });

    await Promise.all([
      createRosterStudentForWorkspace({
        workspaceId: fixture.workspaceA.id,
        displayName: "Jeff",
        mentionHandle: "jeff",
        classGroupId: classGroup.id,
      }),
      archiveClassGroupForWorkspace({
        workspaceId: fixture.workspaceA.id,
        classGroupId: classGroup.id,
      }),
    ]);

    const [storedClass, activeStudents] = await Promise.all([
      database.classGroup.findUnique({ where: { id: classGroup.id } }),
      database.rosterStudent.count({
        where: { classGroupId: classGroup.id, archivedAt: null },
      }),
    ]);

    expect(storedClass?.archivedAt !== null && activeStudents > 0).toBe(false);
  });

  it("rechecks the class when PostgreSQL rejects the write at commit", async () => {
    const scope = {
      workspaceId: fixture.workspaceA.id,
      classGroupId: (
        await database.classGroup.create({
          data: {
            workspaceId: fixture.workspaceA.id,
            name: "History",
            nameKey: "history",
          },
        })
      ).id,
    };

    // Archiving commits while the student insert is still open, so each transaction
    // has read what the other wrote and only the insert's COMMIT can fail.
    const write = vi.fn(
      async (transaction: Parameters<Parameters<typeof writeWithActiveClass>[1]>[0]) => {
        await transaction.rosterStudent.create({
          data: { ...scope, displayName: "Nina", mentionHandle: "nina" },
        });
        await expect(archiveClassGroupForWorkspace(scope)).resolves.toMatchObject({
          success: true,
        });
      }
    );

    await expect(writeWithActiveClass(scope, write)).rejects.toBeInstanceOf(
      ActiveClassChangedError
    );
    expect(write).toHaveBeenCalledTimes(1);
    await expect(
      database.rosterStudent.count({ where: { classGroupId: scope.classGroupId } })
    ).resolves.toBe(0);
  });
});

describe("retried evidence saves", () => {
  const evidenceDate = new Date().toISOString().slice(0, 10);

  async function save(changes: {
    sourceDraftId: string;
    evidenceNote?: string;
    photoBytes?: Uint8Array;
  }) {
    return saveValidatedEvidenceForWorkspace({
      workspaceId: fixture.workspaceA.id,
      workspaceCreatedAt: new Date(Date.now() - 2 * 86_400_000),
      input: {
        draftRevision: 0,
        rosterStudentId: fixture.studentA.id,
        evidenceDate,
        evidenceDateOffsetMinutes: 0,
        evidenceNote: "Mary explained the first step.",
        summary: "Mary · reading",
        evidenceType: "Academic check-in",
        topic: "reading",
        behavior: ["used a strategy"],
        tags: ["reading"],
        followUpNotes: ["Try the next passage"],
        ...changes,
      },
    });
  }

  const savedForDraft = (sourceDraftId: string) =>
    database.evidenceRecord.findMany({
      where: { sourceDraftId },
      include: { photo: true },
    });

  it("keeps one record and one photo across sequential retries", async () => {
    const photoBytes = await sharp({
      create: { width: 40, height: 30, channels: 3, background: "white" },
    })
      .webp()
      .toBuffer();
    const draft = { sourceDraftId: "draft_sequential", photoBytes };

    const first = await save(draft);
    const [saved] = await savedForDraft(draft.sourceDraftId);
    expect(first).toMatchObject({ success: true, evidenceId: saved.id });
    expect(await save(draft)).toEqual(first);

    expect(
      await save({ ...draft, evidenceNote: "Mary changed her answer." })
    ).toMatchObject({
      success: false,
      draft: { status: "ended", as: "approved" },
    });
    expect(await savedForDraft(draft.sourceDraftId)).toEqual([saved]);
  });

  it("keeps one record when the same draft is submitted concurrently", async () => {
    const draft = { sourceDraftId: "draft_concurrent" };

    const results = await Promise.all(
      Array.from({ length: 8 }, () => save(draft))
    );

    const saved = await savedForDraft(draft.sourceDraftId);
    expect(saved).toHaveLength(1);
    for (const result of results) {
      expect(result).toMatchObject({ success: true, evidenceId: saved[0].id });
    }
  });

  it("does not save an approved draft again after its record is deleted", async () => {
    const draft = { sourceDraftId: "draft_deleted" };
    const first = await save(draft);
    if (!first.success) throw new Error(first.error);
    await deleteEvidenceForWorkspace({
      workspaceId: fixture.workspaceA.id,
      input: { evidenceId: first.evidenceId },
    });

    await expect(save(draft)).resolves.toMatchObject({
      success: false,
      draft: { status: "ended", as: "approved" },
    });
    expect(await savedForDraft(draft.sourceDraftId)).toEqual([]);
  });

  it("scopes draft IDs to a workspace and allows evidence without one", async () => {
    const teacher = await database.teacherProfile.create({
      data: {
        clerkUserId: "integration_teacher_retry",
        displayName: "Teacher",
        workspace: { create: {} },
      },
      include: { workspace: true },
    });
    const otherStudent = await database.rosterStudent.create({
      data: {
        workspaceId: teacher.workspace!.id,
        displayName: "Jeff",
        mentionHandle: "jeff",
      },
    });
    const create = (
      sourceDraftId: string | null,
      student = fixture.studentA as { id: string; workspaceId: string }
    ) =>
      database.evidenceRecord.create({
        data: {
          workspaceId: student.workspaceId,
          rosterStudentId: student.id,
          validatedAt: new Date(),
          sourceDraftId,
        },
      });

    await create("draft_scoped");
    await create("draft_scoped", otherStudent);
    await create(null);
    await create(null);
    await expect(create("draft_scoped")).rejects.toMatchObject({
      code: "P2002",
    });
  });
});

describe("evidence archiving removal migration", () => {
  const [guardBody, dropColumn] = readFileSync(
    join(
      process.cwd(),
      "prisma/migrations/20261218000000_remove_evidence_archiving/migration.sql"
    ),
    "utf8"
  ).split("END $$;");
  const guard = `${guardBody}END $$`;
  const rollback = new Error("rollback");

  async function inRolledBackLegacySchema(
    run: (transaction: Parameters<Parameters<typeof database.$transaction>[0]>[0]) => Promise<void>
  ) {
    await expect(
      database.$transaction(async (transaction) => {
        await transaction.$executeRawUnsafe(
          'ALTER TABLE "EvidenceRecord" ADD COLUMN "archivedAt" TIMESTAMP(3)'
        );
        await run(transaction);
        throw rollback;
      })
    ).rejects.toBe(rollback);
  }

  it("refuses to drop the column while archived evidence exists", async () => {
    await inRolledBackLegacySchema(async (transaction) => {
      await transaction.evidenceRecord.create({
        data: {
          id: "evidence_legacy_archived",
          workspaceId: fixture.workspaceA.id,
          rosterStudentId: fixture.studentA.id,
          evidenceNote: "Teacher-reviewed evidence.",
          validatedAt: new Date(),
        },
      });
      await transaction.$executeRawUnsafe(
        `UPDATE "EvidenceRecord" SET "archivedAt" = now() WHERE id = 'evidence_legacy_archived'`
      );

      await expect(transaction.$executeRawUnsafe(guard)).rejects.toThrow(
        /1 archived evidence record\(s\) exist/
      );
    });

    await expect(
      database.evidenceRecord.findUnique({ where: { id: "evidence_legacy_archived" } })
    ).resolves.toBeNull();
  });

  it("drops the column when no archived evidence exists", async () => {
    await inRolledBackLegacySchema(async (transaction) => {
      await transaction.$executeRawUnsafe(guard);
      await transaction.$executeRawUnsafe(dropColumn.trim());
    });
  });
});

describe("workspace export", () => {
  it("requires an accepted owner and includes only that workspace, across archives and class moves", async () => {
    const { workspaceA, workspaceB, classB } = fixture;
    const owner = { workspaceId: workspaceB.id, teacherProfileId: workspaceB.teacherProfileId };
    expect(await readWorkspaceExport(owner, database)).toBeNull();
    await database.betaAgreementAcceptance.createMany({
      data: [workspaceA, workspaceB].map(({ teacherProfileId }) => ({
        teacherProfileId,
        ...CURRENT_BETA_AGREEMENT,
        appRelease: "test",
      })),
    });
    expect(await readWorkspaceExport({ ...owner, workspaceId: workspaceA.id }, database)).toBeNull();

    const historical = await database.classGroup.create({
      data: { workspaceId: workspaceB.id, name: "Art", nameKey: "art", archivedAt: new Date() },
    });
    const student = await database.rosterStudent.create({
      data: {
        workspaceId: workspaceB.id, classGroupId: classB.id, displayName: "Stacy",
        mentionHandle: "stacy", schoolLocalId: "0012", archivedAt: new Date(),
      },
    });
    // The draft ID only guards save retries, so exports leave it out.
    const record = await database.evidenceRecord.create({
      omit: { sourceDraftId: true },
      data: {
        sourceDraftId: "draft_exported",
        workspaceId: workspaceB.id, rosterStudentId: student.id, classGroupId: historical.id,
        evidenceDate: new Date("2026-06-17T12:00:00Z"), validatedAt: new Date(),
        evidenceNote: '  =1+2, "reviewed"\nExactly as approved.  ',
        evidenceType: "Observation", topic: "Shapes", summary: "Identified shapes",
        supportLevel: "Independent", context: "Small group", performance: "Accurate",
        behavior: "Focused", communication: "Spoken", followUpNeeded: true,
        followUpNotes: "Try again", tags: ["shapes", "math"],
      },
    });
    const photoOnly = await database.evidenceRecord.create({
      omit: { sourceDraftId: true },
      data: { workspaceId: workspaceB.id, rosterStudentId: student.id, validatedAt: new Date() },
    });
    const photo = await database.evidencePhoto.create({
      data: {
        id: "../private", workspaceId: workspaceB.id, evidenceRecordId: photoOnly.id,
        contentType: "image/webp", byteSize: 3, width: 2, height: 1,
        imageData: new Uint8Array([9, 8, 7]),
      },
    });
    const otherRecord = await database.evidenceRecord.create({
      data: {
        workspaceId: workspaceA.id, rosterStudentId: fixture.studentA.id,
        validatedAt: new Date(), evidenceNote: "Other workspace",
      },
    });
    await database.evidencePhoto.create({
      data: {
        workspaceId: workspaceA.id, evidenceRecordId: otherRecord.id,
        contentType: "image/webp", byteSize: 2, width: 1, height: 1,
        imageData: new Uint8Array([1, 2]),
      },
    });

    const snapshot = await readWorkspaceExport(owner, database);
    if (!snapshot) throw new Error("Expected an export");
    const files = new Map<string, Buffer>();
    for await (const file of workspaceFiles(snapshot)) files.set(file.path, Buffer.from(file.data));
    const json = JSON.parse(files.get("workspace.json")!.toString());
    const teacherProfile = await database.teacherProfile.findUniqueOrThrow({
      where: { id: owner.teacherProfileId },
      select: { id: true, displayName: true, createdAt: true, updatedAt: true },
    });
    const { imageData, ...metadata } = photo;
    expect(json).toEqual(JSON.parse(JSON.stringify({
      ...workspaceB,
      // Names the code that opens drafts, which the export leaves out.
      draftKeyId: undefined,
      teacherProfile,
      classGroups: [classB, historical].sort((a, b) => a.id.localeCompare(b.id)),
      rosterStudents: [student],
      evidenceRecords: [record, photoOnly].sort((a, b) => a.id.localeCompare(b.id)),
      evidencePhotos: [{ ...metadata, path: "photos/000001.webp" }],
    })));
    expect(files.get("photos/000001.webp")).toEqual(Buffer.from(imageData));
    expect(files.get("students.csv")?.toString()).toContain("0012," + classB.id + ",Math");
    expect(files.get("evidence.csv")?.toString()).toContain(historical.id + ",Art");
    expect(files.get("evidence.csv")?.toString()).toContain(`"'  =1+2, ""reviewed""`);
    expect(files.get("evidence.csv")?.toString()).toContain("photos/000001.webp");
    expect(Buffer.concat([...files.values()]).toString()).not.toContain(workspaceA.id);

    await database.evidenceRecord.delete({ where: { id: photoOnly.id } });
    await expect(snapshot.photoFiles().next()).rejects.toThrow("Stored photo unavailable");
  });

  it("exports active students without evidence and history beyond the printable report limit", async () => {
    const teacher = await database.teacherProfile.create({
      data: {
        clerkUserId: "integration_export_history",
        displayName: "Teacher",
        betaAgreementAcceptances: { create: { ...CURRENT_BETA_AGREEMENT, appRelease: "test" } },
      },
    });
    const workspace = await database.workspace.create({ data: { teacherProfileId: teacher.id } });
    const workspaceId = workspace.id;
    const group = await database.classGroup.create({
      data: { workspaceId, name: "Reading", nameKey: "reading" },
    });
    const [student, empty] = await database.rosterStudent.createManyAndReturn({
      data: ["Mary", "Stacy"].map((displayName) => ({
        workspaceId, classGroupId: group.id, displayName, mentionHandle: displayName.toLowerCase(),
      })),
    });
    await database.evidenceRecord.createMany({
      data: Array.from({ length: 301 }, (_, i) => ({
        workspaceId, rosterStudentId: student.id, classGroupId: group.id, validatedAt: new Date(),
        evidenceNote: `Reviewed evidence ${i + 1}`,
      })),
    });

    const snapshot = await readWorkspaceExport({ workspaceId, teacherProfileId: teacher.id }, database);
    expect(snapshot?.workspace.rosterStudents).toContainEqual(empty);
    expect(snapshot?.workspace.evidenceRecords).toHaveLength(301);
    expect(new Set(snapshot?.workspace.evidenceRecords.map(({ id }) => id)).size).toBe(301);
  });
});
