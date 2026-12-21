import "server-only";

import { prisma } from "@/lib/db/prisma";
import { withSerializableTransactionRetry } from "@/lib/db/serializable-transaction";
import type { Prisma } from "@/lib/generated/prisma/client";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";
import type { OperatorSession } from "./operator-auth";

export type Transaction = Prisma.TransactionClient;
export class DistrictError extends Error {}

export function check(condition: unknown): asserts condition {
  if (!condition) throw new DistrictError("Check the target and refresh the district review.");
}

export function identifier(value: unknown): asserts value is string {
  check(
    typeof value === "string" && value.length <= INPUT_LIMITS.identifier && /^[a-zA-Z0-9_-]+$/.test(value)
  );
}

export function serializable<T>(run: (tx: Transaction) => Promise<T>) {
  return withSerializableTransactionRetry(() =>
    prisma.$transaction(run, { isolationLevel: "Serializable", timeout: 30000 })
  );
}

export const activeWorkspaceSelect = {
  id: true,
  createdAt: true,
  district: { select: { name: true } },
} as const;

// Every membership change writes the district row. A concurrent termination
// must either see the new assignment or retry against the ended district.
export async function touchActiveDistrict(tx: Transaction, id: string, name: string) {
  identifier(id);
  check(typeof name === "string" && name.length <= INPUT_LIMITS.districtName);
  const updated = await tx.district.updateMany({
    where: { id, name, archivedAt: null, terminatedAt: null },
    data: { revision: { increment: 1 } },
  });
  check(updated.count === 1);
}

export async function resumeIndependent(tx: Transaction, teacherProfileIds: string[]) {
  if (!teacherProfileIds.length) return;
  const personal = await tx.workspace.findMany({
    where: { teacherProfileId: { in: teacherProfileIds }, districtId: null, closedAt: { not: null } },
    select: { id: true, teacherProfileId: true },
  });
  await tx.workspace.updateMany({
    where: { id: { in: personal.map(({ id }) => id) }, districtId: null },
    data: { closedAt: null },
  });
  const existing = new Set(personal.map(({ teacherProfileId }) => teacherProfileId));
  const missing = teacherProfileIds.filter((id) => !existing.has(id));
  if (missing.length)
    await tx.workspace.createMany({ data: missing.map((teacherProfileId) => ({ teacherProfileId })) });
}

export type MembershipChange = {
  targetClerkUserId: string;
  workspaceId: string | null;
  source: { id: string; name: string } | null;
  destination: { id: string; name: string } | null;
  confirmation: string;
};

// Never re-label a populated workspace. A returning teacher also starts a
// separate assignment, so previous student records stay inaccessible.
export async function changeDistrictMembership(operator: OperatorSession, input: MembershipChange) {
  const { targetClerkUserId, workspaceId, source, destination, confirmation } = input;
  identifier(targetClerkUserId);
  if (workspaceId !== null) identifier(workspaceId);
  check(targetClerkUserId.length <= INPUT_LIMITS.clerkUserId);
  for (const district of [source, destination]) {
    if (district === null) continue;
    identifier(district?.id);
    check(typeof district.name === "string" && district.name.length <= INPUT_LIMITS.districtName);
  }
  check(source?.id !== destination?.id);
  check(confirmation === (destination ?? source)?.name);
  return serializable(async (tx) => {
    const teacher = await tx.teacherProfile.upsert({
      where: { clerkUserId: targetClerkUserId },
      update: {},
      create: { clerkUserId: targetClerkUserId, displayName: "Teacher" },
      select: { id: true },
    });
    const current = await tx.workspace.findFirst({
      where: { teacherProfileId: teacher.id, closedAt: null },
      select: { id: true, districtId: true },
    });
    check((current?.id ?? null) === workspaceId && (current?.districtId ?? null) === (source?.id ?? null));
    const audit = {
      operatorClerkUserId: operator.clerkUserId,
      targetClerkUserId,
      outcome: "SUCCEEDED",
      completedAt: new Date(),
    } as const;
    if (current) {
      const closed = await tx.workspace.updateMany({
        where: {
          id: current.id,
          teacherProfileId: teacher.id,
          districtId: current.districtId,
          closedAt: null,
        },
        data: { closedAt: new Date() },
      });
      check(closed.count === 1);
      if (source) {
        await touchActiveDistrict(tx, source.id, source.name);
        await tx.districtActionAudit.create({
          data: {
            ...audit,
            action: "UNLINK",
            districtId: source.id,
            districtName: source.name,
            workspaceIds: [current.id],
          },
        });
      }
    }
    if (!destination) return resumeIndependent(tx, [teacher.id]);
    await touchActiveDistrict(tx, destination.id, destination.name);
    const next = await tx.workspace.create({
      data: { teacherProfileId: teacher.id, districtId: destination.id, name: "District workspace" },
    });
    await tx.districtActionAudit.create({
      data: {
        ...audit,
        action: "LINK",
        districtId: destination.id,
        districtName: destination.name,
        workspaceIds: [next.id],
      },
    });
  });
}
