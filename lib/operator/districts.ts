import "server-only";

import { createHash } from "node:crypto";
import { prisma } from "@/lib/db/prisma";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";
import { check, identifier, resumeIndependent, serializable, type Transaction } from "./district-membership";
export { DistrictError } from "./district-membership";
import type { OperatorSession } from "./operator-auth";

export async function listDistricts() {
  return prisma.district.findMany({
    orderBy: { nameKey: "asc" },
    select: { id: true, name: true, archivedAt: true, terminatedAt: true },
  });
}

function districtName(input: string) {
  check(typeof input === "string" && input.length <= INPUT_LIMITS.districtName);
  const name = input.trim().replace(/\s+/g, " ");
  check(name && !/[\p{Cc}\p{Cf}]/u.test(name));
  return { name, nameKey: name.normalize("NFKC").toLowerCase() };
}

export async function createDistrict(operator: OperatorSession, input: string) {
  const data = districtName(input);
  return serializable(async (tx) => {
    const district = await tx.district.create({ data, select: { id: true, name: true } });
    await tx.districtActionAudit.create({
      data: {
        operatorClerkUserId: operator.clerkUserId,
        districtId: district.id,
        districtName: district.name,
        action: "CREATE",
        workspaceIds: [],
        outcome: "SUCCEEDED",
        completedAt: new Date(),
      },
    });
    return district;
  });
}

export async function renameDistrict(operator: OperatorSession, id: string, previous: string, input: string) {
  identifier(id);
  check(typeof previous === "string" && previous.length <= INPUT_LIMITS.districtName);
  const data = districtName(input);
  check(previous !== data.name);
  return serializable(async (tx) => {
    const changed = await tx.district.updateMany({
      where: { id, name: previous, terminatedAt: null },
      data: { ...data, revision: { increment: 1 } },
    });
    check(changed.count === 1);
    await tx.districtActionAudit.create({
      data: {
        operatorClerkUserId: operator.clerkUserId,
        districtId: id,
        districtName: data.name,
        action: "RENAME",
        workspaceIds: [],
        outcome: "SUCCEEDED",
        completedAt: new Date(),
      },
    });
  });
}

// Bind the review to the actual membership and record versions. Counts alone
// cannot distinguish two rosters of the same size. No student content is read.
async function readScope(tx: Transaction, districtId: string) {
  const district = await tx.district.findUnique({
    where: { id: districtId },
    select: { id: true, name: true, createdAt: true, archivedAt: true, terminatedAt: true, revision: true },
  });
  check(district && !district.terminatedAt);
  const invitations = await tx.districtInvitation.findMany({
    where: { districtId },
    orderBy: { id: "asc" },
    select: { id: true, clerkInvitationId: true },
  });
  const members = await tx.workspace.findMany({
    where: { districtId },
    orderBy: { id: "asc" },
    select: { id: true, teacherProfileId: true, updatedAt: true, closedAt: true },
  });
  const workspaceIds = members.map(({ id }) => id);
  const where = { workspaceId: { in: workspaceIds }, workspace: { districtId } };
  const digest = createHash("sha256").update(JSON.stringify([district, members, invitations]));
  const pageSize = 1000;
  const page = (after?: string) =>
    ({
      where: { ...where, ...(after !== undefined && { id: { gt: after } }) },
      orderBy: { id: "asc" },
      take: pageSize,
      select: { workspaceId: true, id: true, updatedAt: true },
    }) as const;

  async function count(load: (after?: string) => Promise<{ id: string }[]>) {
    let total = 0;
    let after: string | undefined;
    for (;;) {
      const rows = await load(after);
      digest.update(JSON.stringify(rows));
      total += rows.length;
      if (rows.length < pageSize) return total;
      after = rows[rows.length - 1].id;
    }
  }
  const counts = {
    classGroupCount: await count((after) => tx.classGroup.findMany(page(after))),
    rosterStudentCount: await count((after) => tx.rosterStudent.findMany(page(after))),
    evidenceRecordCount: await count((after) => tx.evidenceRecord.findMany(page(after))),
    evidencePhotoCount: await count((after) =>
      tx.evidencePhoto.findMany({
        ...page(after),
        select: { workspaceId: true, id: true, createdAt: true, evidenceRecordId: true },
      })
    ),
  };
  return { district, members, invitations, workspaceIds, counts, scopeDigest: digest.digest("hex") };
}

export async function reviewDistrict(operator: OperatorSession, districtId: string) {
  identifier(districtId);
  return prisma.$transaction(
    async (tx) => {
      const { district, members, invitations, workspaceIds, counts, scopeDigest } = await readScope(
        tx,
        districtId
      );
      const audit = await tx.districtActionAudit.create({
        data: {
          operatorClerkUserId: operator.clerkUserId,
          districtId,
          districtName: district.name,
          action: "PREVIEW",
          workspaceIds,
          scopeDigest,
          ...counts,
          outcome: "SUCCEEDED",
          completedAt: new Date(),
        },
        select: { id: true },
      });
      return {
        id: district.id,
        name: district.name,
        workspaceIds,
        counts,
        previewId: audit.id,
        activeCount: members.filter((member) => !member.closedAt).length,
        invitationCount: invitations.length,
      };
    },
    { isolationLevel: "RepeatableRead", timeout: 30000 }
  );
}

export type DistrictReview = Awaited<ReturnType<typeof reviewDistrict>>;
export type DistrictRequest = {
  districtId: string;
  previewId: string;
  confirmation: string;
};

export type DistrictMutation = "DELETE_DATA" | "ARCHIVE" | "RESTORE" | "TERMINATE";

export async function startDistrictOperation(
  operator: OperatorSession,
  input: DistrictRequest,
  action: "EXPORT" | DistrictMutation
) {
  const { districtId, previewId, confirmation } = input;
  identifier(districtId);
  identifier(previewId);
  check(typeof confirmation === "string" && confirmation.length <= INPUT_LIMITS.districtName + 10);
  const operatorClerkUserId = operator.clerkUserId;
  const review = await prisma.districtActionAudit.findFirst({
    where: {
      id: previewId,
      districtId,
      operatorClerkUserId,
      action: "PREVIEW",
      outcome: "SUCCEEDED",
      createdAt: { gte: new Date(Date.now() - 10 * 60_000) },
    },
    select: {
      districtName: true,
      workspaceIds: true,
      scopeDigest: true,
      classGroupCount: true,
      rosterStudentCount: true,
      evidenceRecordCount: true,
      evidencePhotoCount: true,
    },
  });
  check(
    review?.scopeDigest && (review.workspaceIds.length || (action !== "EXPORT" && action !== "DELETE_DATA"))
  );
  const audit = await prisma.districtActionAudit.create({
    data: {
      operatorClerkUserId,
      districtId,
      action,
      outcome: "STARTED",
      ...review,
      deletionPreviewId: action === "EXPORT" ? null : previewId,
    },
    select: { id: true },
  });

  async function verify(tx: Transaction) {
    if (action !== "EXPORT") {
      await tx.$queryRaw`SELECT "id" FROM "District" WHERE "id" = ${districtId} FOR UPDATE`;
      // Hold membership stable until the purge and its audit commit together.
      await tx.$queryRaw`SELECT "id" FROM "Workspace"
        WHERE "districtId" = ${districtId} ORDER BY "id" FOR UPDATE`;
    }
    const scope = await readScope(tx, districtId);
    check(scope.scopeDigest === review?.scopeDigest);
    const verb = action === "DELETE_DATA" ? "DELETE" : action;
    check(confirmation === verb + " " + scope.district.name);
    return scope;
  }
  async function finish(outcome: "SUCCEEDED" | "FAILED", tx: Transaction = prisma) {
    await tx.districtActionAudit.update({
      where: { id: audit.id, operatorClerkUserId, districtId, outcome: "STARTED" },
      data: { outcome, completedAt: new Date() },
    });
  }
  return { verify, finish };
}

export async function mutateDistrict(
  operator: OperatorSession,
  input: DistrictRequest,
  action: DistrictMutation
) {
  check(["DELETE_DATA", "ARCHIVE", "RESTORE", "TERMINATE"].includes(action));
  const audit = await startDistrictOperation(operator, input, action);
  try {
    return await serializable(async (tx) => {
      const { district, members, invitations, workspaceIds, counts } = await audit.verify(tx);
      const districtId = district.id;
      const now = new Date();
      if (action === "DELETE_DATA") check(Object.values(counts).some(Boolean));
      if (action === "ARCHIVE") check(!district.archivedAt);
      if (action === "RESTORE") check(district.archivedAt);
      if (action === "DELETE_DATA" || action === "TERMINATE") {
        const where = { workspaceId: { in: workspaceIds }, workspace: { districtId } };
        check((await tx.evidencePhoto.deleteMany({ where })).count === counts.evidencePhotoCount);
        check((await tx.evidenceRecord.deleteMany({ where })).count === counts.evidenceRecordCount);
        check((await tx.rosterStudent.deleteMany({ where })).count === counts.rosterStudentCount);
        check((await tx.classGroup.deleteMany({ where })).count === counts.classGroupCount);
      }
      const ending = action === "ARCHIVE" || action === "TERMINATE";
      if (ending) {
        const active = members.filter((member) => !member.closedAt);
        if (action === "TERMINATE") {
          check(
            (await tx.workspace.deleteMany({ where: { districtId, id: { in: workspaceIds } } })).count ===
              members.length
          );
        } else {
          check(
            (
              await tx.workspace.updateMany({
                where: { districtId, closedAt: null },
                data: { closedAt: now },
              })
            ).count === active.length
          );
        }
        await resumeIndependent(
          tx,
          active.map(({ teacherProfileId }) => teacherProfileId)
        );
        check(
          (await tx.districtInvitation.deleteMany({ where: { districtId } })).count === invitations.length
        );
      }
      await tx.district.update({
        where: { id: districtId },
        data: {
          revision: { increment: 1 },
          ...(action === "ARCHIVE" && { archivedAt: now }),
          ...(action === "RESTORE" && { archivedAt: null }),
          ...(action === "TERMINATE" && { terminatedAt: now }),
        },
      });
      await audit.finish("SUCCEEDED", tx);
      return { counts, revoked: ending ? invitations : [] };
    });
  } catch (error) {
    await audit.finish("FAILED");
    throw error;
  }
}

export async function deleteDistrictData(operator: OperatorSession, input: DistrictRequest) {
  return (await mutateDistrict(operator, input, "DELETE_DATA")).counts;
}
