import "server-only";

import type { CurrentWorkspace } from "@/lib/auth/get-current-workspace";
import { CURRENT_BETA_AGREEMENT } from "@/lib/beta-agreement/beta-agreement-versions";
import { prisma } from "@/lib/db/prisma";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

const PHOTO_BATCH_SIZE = 8;

export async function readWorkspaceExport(
  owner: Pick<CurrentWorkspace, "workspaceId" | "teacherProfileId">,
  database = prisma
) {
  return readSnapshot(owner, null, database);
}

// Only the district operator workflow supplies this scope. Inactive teachers
// and those without a current acknowledgement still have district records.
export async function readDistrictMemberExport(
  member: { workspaceId: string; teacherProfileId: string; districtId: string },
  database = prisma
) {
  if (!member.districtId) return null;
  return readSnapshot(member, member.districtId, database);
}

async function readSnapshot(
  { workspaceId, teacherProfileId }: Pick<CurrentWorkspace, "workspaceId" | "teacherProfileId">,
  districtId: string | null,
  database: typeof prisma
) {
  if (!workspaceId || !teacherProfileId) return null;

  const membership = districtId ? { districtId } : { closedAt: null };
  const scope = {
    where: { workspaceId, ...(districtId && { workspace: membership }) },
    orderBy: { id: "asc" },
  } as const;
  const snapshot = await database.$transaction(
    async (tx) => {
      const workspace = await tx.workspace.findFirst({
        where: {
          id: workspaceId,
          teacherProfileId,
          ...membership,
          ...(!districtId && {
            teacherProfile: {
              betaAgreementAcceptances: {
                some: { agreementVersion: CURRENT_BETA_AGREEMENT.agreementVersion },
              },
            },
          }),
        },
        select: {
          id: true,
          name: true,
          districtId: true,
          closedAt: true,
          teacherProfileId: true,
          createdAt: true,
          updatedAt: true,
          teacherProfile: {
            select: { id: true, displayName: true, createdAt: true, updatedAt: true },
          },
        },
      });
      if (!workspace) return null;

      const classGroups = await tx.classGroup.findMany({
        ...scope,
        select: {
          id: true, workspaceId: true, name: true, nameKey: true,
          createdAt: true, updatedAt: true, archivedAt: true,
        },
      });
      const rosterStudents = await tx.rosterStudent.findMany({
        ...scope,
        select: {
          id: true, workspaceId: true, classGroupId: true,
          displayName: true, mentionHandle: true, schoolLocalId: true,
          createdAt: true, updatedAt: true, archivedAt: true,
        },
      });
      const evidenceRecords = await tx.evidenceRecord.findMany({
        ...scope,
        select: {
          id: true, workspaceId: true, rosterStudentId: true, classGroupId: true,
          evidenceDate: true, evidenceNote: true, summary: true, evidenceType: true,
          topic: true, supportLevel: true, context: true, performance: true,
          communication: true, behavior: true, tags: true, followUpNeeded: true,
          followUpNotes: true, validatedAt: true, createdAt: true, updatedAt: true,
        },
      });
      const evidencePhotos = await tx.evidencePhoto.findMany({
        ...scope,
        select: {
          id: true, workspaceId: true, evidenceRecordId: true,
          contentType: true, byteSize: true, width: true, height: true, createdAt: true,
        },
      });
      return { ...workspace, classGroups, rosterStudents, evidenceRecords, evidencePhotos };
    },
    { isolationLevel: "RepeatableRead" }
  );
  if (!snapshot) return null;

  const evidencePhotos = snapshot.evidencePhotos.map((photo, index) => {
    if (
      photo.contentType !== "image/webp" ||
      photo.byteSize <= 0 ||
      photo.byteSize > INPUT_LIMITS.evidencePhotoStoredBytes
    ) {
      throw new Error("Invalid stored photo metadata.");
    }
    return { ...photo, path: `photos/${String(index + 1).padStart(6, "0")}.webp` };
  });

  // Saved photos are immutable. Release the transaction before the download,
  // then read only its exact photos and fail the stream if a deletion races it.
  async function* photoFiles() {
    for (let start = 0; start < evidencePhotos.length; start += PHOTO_BATCH_SIZE) {
      const batch = evidencePhotos.slice(start, start + PHOTO_BATCH_SIZE);
      const rows = await database.evidencePhoto.findMany({
        where: {
          workspaceId,
          id: { in: batch.map((photo) => photo.id) },
          workspace: { teacherProfileId, ...membership },
        },
        select: { id: true, evidenceRecordId: true, imageData: true, createdAt: true },
      });
      for (const photo of batch) {
        const row = rows.find((item) => item.id === photo.id);
        if (
          !row ||
          row.evidenceRecordId !== photo.evidenceRecordId ||
          row.createdAt.getTime() !== photo.createdAt.getTime() ||
          row.imageData.byteLength !== photo.byteSize
        ) {
          throw new Error("Stored photo unavailable.");
        }
        yield { path: photo.path, data: row.imageData };
      }
    }
  }

  return {
    exportedAt: new Date(),
    workspace: { ...snapshot, evidencePhotos },
    photoFiles,
  };
}

export type WorkspaceExport = NonNullable<Awaited<ReturnType<typeof readWorkspaceExport>>>;
