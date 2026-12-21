import "server-only";

import { randomUUID } from "node:crypto";
import { clerkClient } from "@clerk/nextjs/server";
import { prisma } from "@/lib/db/prisma";
import { routes } from "@/lib/routes";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";
import {
  activeWorkspaceSelect,
  check,
  identifier,
  serializable,
  touchActiveDistrict,
} from "./district-membership";
import type { OperatorSession } from "./operator-auth";

function normalizeEmail(input: string) {
  check(typeof input === "string" && input.length <= INPUT_LIMITS.accountEmail);
  const email = input.trim().toLowerCase();
  check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email));
  return email;
}

export async function lookupTeacher(input: string) {
  const email = normalizeEmail(input);
  const client = await clerkClient();
  const { data, totalCount } = await client.users.getUserList({ emailAddress: [email], limit: 2 });
  if (totalCount === 0) return { email, account: null };
  const user = data[0];
  check(
    totalCount === 1 &&
      user?.primaryEmailAddress?.emailAddress.toLowerCase() === email &&
      user.primaryEmailAddress.verification?.status === "verified"
  );
  const current = await prisma.workspace.findFirst({
    where: { teacherProfile: { clerkUserId: user.id }, closedAt: null },
    select: { id: true, district: { select: { id: true, name: true } } },
  });
  return {
    email,
    account: {
      targetClerkUserId: user.id,
      name: user.fullName || email,
      workspaceId: current?.id ?? null,
      source: current?.district ?? null,
    },
  };
}

export async function revokeInvitations(invitations: { clerkInvitationId: string | null }[]) {
  if (!invitations.length) return true;
  // Local enrollment is already invalid. A provider outage must never undo it.
  try {
    const client = await clerkClient();
    let complete = true;
    for (const { clerkInvitationId } of invitations) {
      if (!clerkInvitationId) continue;
      try {
        await client.invitations.revokeInvitation(clerkInvitationId);
      } catch {
        complete = false;
      }
    }
    return complete;
  } catch {
    return false;
  }
}

export async function inviteTeacher(
  operator: OperatorSession,
  districtId: string,
  name: string,
  input: string
) {
  identifier(districtId);
  check(typeof name === "string" && name.length <= INPUT_LIMITS.districtName);
  const { email, account } = await lookupTeacher(input);
  check(!account);
  const origin = new URL(process.env.CLASSTRACE_APP_ORIGIN ?? "");
  check(origin.protocol === "https:" && !origin.username && !origin.password);
  const id = randomUUID();
  const operatorClerkUserId = operator.clerkUserId;
  // Reserve before delivery. Concurrent cancellation can only invalidate the
  // token. The email alone never authorizes enrollment.
  await serializable(async (tx) => {
    await touchActiveDistrict(tx, districtId, name);
    await tx.districtInvitation.create({
      data: { id, email, operatorClerkUserId, districtId, expiresAt: new Date(Date.now() + 7 * 86400000) },
    });
    await tx.districtActionAudit.create({
      data: {
        id,
        operatorClerkUserId,
        districtId,
        districtName: name,
        action: "INVITE",
        workspaceIds: [],
        outcome: "STARTED",
      },
    });
  });
  let clerkInvitationId: string | null = null;
  try {
    const client = await clerkClient();
    const sent = await client.invitations.createInvitation({
      emailAddress: email,
      publicMetadata: { classTraceEnrollment: id },
      redirectUrl: new URL(routes.signUp, origin).href,
      expiresInDays: 7,
      notify: true,
    });
    clerkInvitationId = sent.id;
    await serializable(async (tx) => {
      await tx.districtInvitation.update({ where: { id, districtId }, data: { clerkInvitationId } });
      await tx.districtActionAudit.update({
        where: { id, districtId },
        data: { outcome: "SUCCEEDED", completedAt: new Date() },
      });
    });
  } catch (error) {
    await serializable(async (tx) => {
      await tx.districtInvitation.deleteMany({ where: { id, districtId } });
      await tx.districtActionAudit.update({
        where: { id, districtId },
        data: { outcome: "FAILED", completedAt: new Date() },
      });
    });
    if (clerkInvitationId) await revokeInvitations([{ clerkInvitationId }]);
    throw error;
  }
}

export async function cancelInvitation(operator: OperatorSession, districtId: string, id: string) {
  identifier(districtId);
  identifier(id);
  const invitation = await serializable(async (tx) => {
    const removed = await tx.districtInvitation.delete({
      where: { id, districtId },
      include: { district: { select: { name: true } } },
    });
    await touchActiveDistrict(tx, districtId, removed.district.name);
    await tx.districtActionAudit.create({
      data: {
        operatorClerkUserId: operator.clerkUserId,
        districtId,
        districtName: removed.district.name,
        action: "CANCEL_INVITE",
        outcome: "SUCCEEDED",
        completedAt: new Date(),
        workspaceIds: [],
      },
    });
    return removed;
  });
  return revokeInvitations([invitation]);
}

export async function claimInvitation(
  teacherProfileId: string,
  clerkUserId: string,
  user: {
    id: string;
    publicMetadata: Record<string, unknown>;
    primaryEmailAddress: { emailAddress: string; verification: { status: string } | null } | null;
  } | null
) {
  const id = user?.publicMetadata.classTraceEnrollment;
  const primary = user?.primaryEmailAddress;
  if (
    user?.id !== clerkUserId ||
    typeof id !== "string" ||
    id.length > INPUT_LIMITS.identifier ||
    primary?.verification?.status !== "verified"
  )
    return null;
  const email = normalizeEmail(primary.emailAddress);
  return serializable(async (tx) => {
    const invitation = await tx.districtInvitation.findFirst({
      where: {
        id,
        email,
        clerkInvitationId: { not: null },
        expiresAt: { gt: new Date() },
        district: { archivedAt: null, terminatedAt: null },
      },
      include: { district: { select: { name: true } } },
    });
    if (!invitation) return null;
    const fresh = await tx.teacherProfile.findFirst({
      where: { id: teacherProfileId, clerkUserId, workspaces: { none: {} } },
      select: { id: true },
    });
    if (!fresh) return null;
    const { districtId, district, operatorClerkUserId } = invitation;
    await touchActiveDistrict(tx, districtId, district.name);
    await tx.districtInvitation.delete({ where: { id, districtId } });
    const workspace = await tx.workspace.create({
      data: { districtId, teacherProfileId, name: "District workspace" },
      select: activeWorkspaceSelect,
    });
    await tx.districtActionAudit.create({
      data: {
        operatorClerkUserId,
        targetClerkUserId: clerkUserId,
        districtId,
        districtName: district.name,
        action: "ACCEPT_INVITE",
        outcome: "SUCCEEDED",
        completedAt: new Date(),
        workspaceIds: [workspace.id],
      },
    });
    return workspace;
  });
}

async function directoryLabels(ids: string[]) {
  const labels = new Map<string, { label: string; email?: string }>();
  if (!ids.length) return labels;
  const unique = [...new Set(ids)];
  const client = await clerkClient();
  for (let index = 0; index < unique.length; index += 50) {
    const { data } = await client.users.getUserList({ userId: unique.slice(index, index + 50), limit: 50 });
    for (const user of data) {
      const label = [user.fullName, user.primaryEmailAddress?.emailAddress].filter(Boolean).join(" · ");
      if (label)
        labels.set(user.id, {
          label,
          email:
            user.primaryEmailAddress?.verification?.status === "verified"
              ? user.primaryEmailAddress.emailAddress
              : undefined,
        });
    }
  }
  return labels;
}

export async function districtDetails(districtId: string) {
  identifier(districtId);
  const district = await prisma.district.findUnique({
    where: { id: districtId },
    select: {
      name: true,
      archivedAt: true,
      terminatedAt: true,
      invitations: { select: { id: true, email: true, expiresAt: true }, orderBy: { email: "asc" } },
      workspaces: {
        orderBy: [{ closedAt: { sort: "desc", nulls: "first" } }, { createdAt: "desc" }],
        select: {
          id: true,
          createdAt: true,
          closedAt: true,
          teacherProfile: { select: { clerkUserId: true } },
          _count: {
            select: { classGroups: true, rosterStudents: true, evidenceRecords: true, evidencePhotos: true },
          },
        },
      },
    },
  });
  check(district);
  const { workspaces, ...info } = district;
  const labels = await directoryLabels(workspaces.map((row) => row.teacherProfile.clerkUserId));
  return {
    ...info,
    members: workspaces.map(({ teacherProfile, ...row }) => ({
      ...row,
      targetClerkUserId: teacherProfile.clerkUserId,
      email: labels.get(teacherProfile.clerkUserId)?.email,
      label: labels.get(teacherProfile.clerkUserId)?.label ?? "Account unavailable",
    })),
  };
}

export async function districtHistory(districtId: string, before?: string) {
  identifier(districtId);
  if (before !== undefined) identifier(before);
  const rows = await prisma.districtActionAudit.findMany({
    where: { districtId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 26,
    ...(before && { cursor: { id: before, districtId }, skip: 1 }),
    select: {
      id: true,
      action: true,
      outcome: true,
      districtName: true,
      createdAt: true,
      completedAt: true,
      operatorClerkUserId: true,
      targetClerkUserId: true,
      workspaceIds: true,
      classGroupCount: true,
      rosterStudentCount: true,
      evidenceRecordCount: true,
      evidencePhotoCount: true,
    },
  });
  const labels = await directoryLabels(
    rows.flatMap((row) => [
      row.operatorClerkUserId,
      ...(row.targetClerkUserId ? [row.targetClerkUserId] : []),
    ])
  );
  return {
    next: rows.length > 25 ? rows[24].id : undefined,
    entries: rows.slice(0, 25).map(({ operatorClerkUserId, targetClerkUserId, workspaceIds, ...row }) => ({
      ...row,
      operator: labels.get(operatorClerkUserId)?.label ?? operatorClerkUserId,
      teacher: targetClerkUserId ? (labels.get(targetClerkUserId)?.label ?? "Former teacher") : null,
      workspaceCount: workspaceIds.length,
    })),
  };
}
