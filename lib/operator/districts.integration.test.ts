import { CURRENT_BETA_AGREEMENT } from "@/lib/beta-agreement/beta-agreement-versions";
import { afterAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { unzip } from "@/lib/export/zip-test-helper";
import { readDistrictMemberExport, readWorkspaceExport } from "@/lib/export/workspace-export";
import { exportDistrict } from "./district-export";
import {
  createDistrict,
  mutateDistrict,
  renameDistrict,
  deleteDistrictData,
  DistrictError,
  reviewDistrict,
} from "./districts";

import { changeDistrictMembership } from "./district-membership";
import {
  lookupTeacher,
  claimInvitation,
  inviteTeacher,
  cancelInvitation,
  districtHistory,
  districtDetails,
} from "./district-teachers";

const clerk = vi.hoisted(() => ({
  users: { getUserList: vi.fn().mockResolvedValue({ totalCount: 0, data: [] }) },
  invitations: { createInvitation: vi.fn(), revokeInvitation: vi.fn() },
}));
vi.mock("@clerk/nextjs/server", () => ({ clerkClient: async () => clerk }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/monitoring/capture-operational-error", () => ({ captureOperationalError: vi.fn() }));

if (
  !process.env.TEST_DATABASE_URL ||
  process.env.DATABASE_URL !== process.env.TEST_DATABASE_URL ||
  process.env.TEST_DATABASE_RESET_ALLOWED !== "1"
) {
  throw new Error("Run through the disposable database test command.");
}

afterAll(() => prisma.$disconnect());

const actor = { clerkUserId: "district_operator" };
type District = { id: string; name: string };

async function move(workspaceId: string, source: District | null, destination: District | null) {
  const { teacherProfile } = await prisma.workspace.findUniqueOrThrow({
    where: { id: workspaceId },
    include: { teacherProfile: true },
  });
  await changeDistrictMembership(actor, {
    workspaceId,
    source,
    destination,
    targetClerkUserId: teacherProfile.clerkUserId,
    confirmation: (destination ?? source)!.name,
  });
  return prisma.workspace.findFirstOrThrow({
    where: { teacherProfileId: teacherProfile.id, closedAt: null },
  });
}

async function request(district: District, verb = "DELETE") {
  const { previewId } = await reviewDistrict(actor, district.id);
  return { districtId: district.id, previewId, confirmation: verb + " " + district.name };
}

async function fixture(key: string, index: number, district?: District) {
  const teacher = await prisma.teacherProfile.create({
    data: { clerkUserId: "private_" + key, displayName: "Teacher" },
  });
  const workspace = await prisma.workspace.create({ data: { teacherProfileId: teacher.id } });
  expect(workspace.districtId).toBeNull();
  const workspaceId = district ? (await move(workspace.id, null, district)).id : workspace.id;
  return { teacherProfileId: teacher.id, ...(await populate(workspaceId, key, index)) };
}

async function populate(workspaceId: string, key: string, index: number) {
  const group = await prisma.classGroup.create({
    data: { workspaceId, name: "Reading", nameKey: "reading", archivedAt: new Date() },
  });
  const student = await prisma.rosterStudent.create({
    data: {
      workspaceId,
      classGroupId: group.id,
      displayName: "Mary",
      mentionHandle: "mary",
      archivedAt: new Date(),
    },
  });
  const evidence = await prisma.evidenceRecord.create({
    data: {
      workspaceId,
      classGroupId: group.id,
      rosterStudentId: student.id,
      evidenceNote: "Reviewed " + key,
      validatedAt: new Date(),
      tags: ["reading"],
    },
  });
  const bytes = Buffer.from([1, 2, index]);
  await prisma.evidencePhoto.create({
    data: {
      workspaceId,
      evidenceRecordId: evidence.id,
      imageData: bytes,
      byteSize: bytes.length,
      contentType: "image/webp",
      width: 1,
      height: 1,
    },
  });
  return { workspaceId, bytes, evidence };
}

describe("district governance", () => {
  it("isolates personal, retained and current records during transfers and termination", async () => {
    const one = await createDistrict(actor, "First");
    const two = await createDistrict(actor, "Second");
    const personal = await fixture("link", 1);
    const { workspaceId, teacherProfileId } = personal;
    await expect(createDistrict(actor, " FIRST ")).rejects.toMatchObject({ code: "P2002" });
    await expect(
      prisma.workspace.update({ where: { id: workspaceId }, data: { districtId: one.id } })
    ).rejects.toThrow();
    await expect(
      prisma.workspace.create({ data: { teacherProfileId, districtId: one.id } })
    ).rejects.toThrow();
    const first = await move(workspaceId, null, one);
    expect((await reviewDistrict(actor, one.id)).counts.rosterStudentCount).toBe(0);
    await populate(first.id, "first", 2);
    const stale = await request(one, "TERMINATE");
    await expect(move(first.id, two, null)).rejects.toThrow(DistrictError);
    await expect(move(first.id, null, two)).rejects.toThrow(DistrictError);
    await expect(move(first.id, one, { ...two, name: one.name })).rejects.toThrow(DistrictError);
    const second = await move(first.id, one, two);
    await expect(move(first.id, one, null)).rejects.toThrow(DistrictError);
    await expect(mutateDistrict(actor, stale, "TERMINATE")).rejects.toThrow(DistrictError);
    expect((await reviewDistrict(actor, two.id)).counts.evidencePhotoCount).toBe(0);
    await populate(second.id, "second", 3);
    await prisma.betaAgreementAcceptance.create({
      data: {
        teacherProfileId,
        agreementVersion: CURRENT_BETA_AGREEMENT.agreementVersion,
        termsVersion: "1",
        privacyVersion: "1",
        appRelease: "test",
      },
    });
    for (const id of [first.id, workspaceId]) {
      expect(await readWorkspaceExport({ teacherProfileId, workspaceId: id })).toBeNull();
    }
    expect(await readWorkspaceExport({ teacherProfileId, workspaceId: second.id })).not.toBeNull();
    await expect(prisma.teacherProfile.delete({ where: { id: teacherProfileId } })).rejects.toThrow();
    for (const [district, key, index] of [
      [one, "first", 2],
      [two, "second", 3],
    ] as const) {
      const zip = await exportDistrict(actor, await request(district, "EXPORT"));
      const files = unzip(Buffer.from(await new Response(zip.stream).arrayBuffer()));
      const data = JSON.parse(files.get("workspaces/000001/workspace.json")!.toString());
      expect(data.evidenceRecords.map((item: { evidenceNote: string }) => item.evidenceNote)).toEqual([
        "Reviewed " + key,
      ]);
      expect(files.get("workspaces/000001/" + data.evidencePhotos[0].path)).toEqual(
        Buffer.from([1, 2, index])
      );
      expect(JSON.parse(files.get("manifest.json")!.toString()).workspaces).toHaveLength(1);
    }
    await mutateDistrict(actor, await request(one, "TERMINATE"), "TERMINATE");
    expect(await prisma.workspace.count({ where: { districtId: one.id } })).toBe(0);
    expect(await prisma.workspace.findFirst({ where: { teacherProfileId, closedAt: null } })).toMatchObject({
      id: second.id,
    });
    expect(await prisma.evidencePhoto.count({ where: { workspaceId: second.id } })).toBe(1);
    await expect(reviewDistrict(actor, one.id)).rejects.toThrow(DistrictError);
    await expect(move(second.id, two, one)).rejects.toThrow(DistrictError);
    await expect(renameDistrict(actor, one.id, one.name, "Restart")).rejects.toThrow();
    const history = await districtHistory(one.id);
    expect(history.entries[0]).toMatchObject({
      action: "TERMINATE",
      outcome: "SUCCEEDED",
      evidencePhotoCount: 1,
    });
    expect(JSON.stringify(history)).not.toMatch(/Mary|Reviewed|second/);
    await mutateDistrict(actor, await request(two, "TERMINATE"), "TERMINATE");
    expect(await prisma.workspace.findMany({ where: { teacherProfileId } })).toEqual([
      expect.objectContaining({ id: workspaceId, closedAt: null, districtId: null }),
    ]);
    expect((await readWorkspaceExport(personal))?.workspace.evidenceRecords).toEqual([personal.evidence]);
  });

  it("archives with retention, restores without granting access, and starts fresh on rejoining", async () => {
    const district = await createDistrict(actor, "Archive");
    const a = await fixture("archive", 4, district);
    const pending = await request(district, "ARCHIVE");
    await renameDistrict(actor, district.id, district.name, "Renamed");
    district.name = "Renamed";
    await expect(mutateDistrict(actor, pending, "ARCHIVE")).rejects.toThrow();
    await mutateDistrict(actor, await request(district, "ARCHIVE"), "ARCHIVE");
    const independent = await prisma.workspace.findFirstOrThrow({
      where: { teacherProfileId: a.teacherProfileId, closedAt: null },
    });
    expect(independent.districtId).toBeNull();
    await expect(move(independent.id, null, district)).rejects.toThrow();
    expect((await reviewDistrict(actor, district.id)).counts.evidencePhotoCount).toBe(1);
    await mutateDistrict(actor, await request(district, "RESTORE"), "RESTORE");
    expect((await reviewDistrict(actor, district.id)).activeCount).toBe(0);
    const fresh = await move(independent.id, null, district);
    expect(fresh.id).not.toBe(a.workspaceId);
    expect(await prisma.evidenceRecord.count({ where: { workspaceId: fresh.id } })).toBe(0);
    expect((await move(fresh.id, district, null)).id).toBe(independent.id);
    await mutateDistrict(actor, await request(district, "TERMINATE"), "TERMINATE");
    expect((await districtDetails(district.id)).members).toEqual([]);
  });

  it("binds a one-use invitation to verified identity and cancels pending enrollment on termination", async () => {
    vi.stubEnv("CLASSTRACE_APP_ORIGIN", "https://classtrace.test");
    const district = await createDistrict(actor, "Invite");
    const other = await createDistrict(actor, "Wrong");
    const email = "teacher@example.test";
    const clerkUserId = "invited";
    clerk.invitations.createInvitation.mockResolvedValueOnce({ id: "ticket" });
    await inviteTeacher(actor, district.id, district.name, email);
    const { id } = (await districtDetails(district.id)).invitations[0];
    const user = {
      id: clerkUserId,
      publicMetadata: { classTraceEnrollment: id },
      primaryEmailAddress: { emailAddress: email, verification: { status: "verified" } },
    };
    expect(clerk.invitations.createInvitation).toHaveBeenCalledWith(
      expect.objectContaining({
        publicMetadata: user.publicMetadata,
        redirectUrl: "https://classtrace.test/sign-up",
      })
    );
    await expect(cancelInvitation(actor, other.id, id)).rejects.toThrow();
    const teacher = await prisma.teacherProfile.create({ data: { clerkUserId, displayName: "Teacher" } });
    expect(await claimInvitation(teacher.id, clerkUserId, { ...user, publicMetadata: {} })).toBeNull();
    for (const primaryEmailAddress of [
      { emailAddress: email, verification: null },
      { emailAddress: "wrong@example.test", verification: { status: "verified" } },
    ]) {
      expect(await claimInvitation(teacher.id, clerkUserId, { ...user, primaryEmailAddress })).toBeNull();
    }
    const fresh = await claimInvitation(teacher.id, clerkUserId, user);
    expect(fresh?.district?.name).toBe(district.name);
    expect(await claimInvitation(teacher.id, clerkUserId, user)).toBeNull();
    clerk.invitations.createInvitation.mockResolvedValueOnce({ id: "pending" });
    await inviteTeacher(actor, district.id, district.name, "pending@example.test");
    const termination = await mutateDistrict(actor, await request(district, "TERMINATE"), "TERMINATE");
    expect(termination.revoked[0].clerkInvitationId).toBe("pending");
    expect(await prisma.districtInvitation.count({ where: { districtId: district.id } })).toBe(0);
    expect(await prisma.workspace.findMany({ where: { teacherProfileId: teacher.id } })).toEqual([
      expect.objectContaining({ districtId: null, closedAt: null }),
    ]);
    await mutateDistrict(actor, await request(other, "TERMINATE"), "TERMINATE");
    vi.unstubAllEnvs();
  });

  it("assigns a verified existing sign-in before first use and rejects unverified or ambiguous matches", async () => {
    const district = await createDistrict(actor, "First login");
    const email = "newaccount@example.test";
    const user = {
      id: "new_account",
      fullName: "Stacy",
      primaryEmailAddress: { emailAddress: email, verification: { status: "verified" } },
    };
    for (const match of [
      { totalCount: 2, data: [user, user] },
      {
        totalCount: 1,
        data: [{ ...user, primaryEmailAddress: { emailAddress: email, verification: null } }],
      },
      {
        totalCount: 1,
        data: [
          {
            ...user,
            primaryEmailAddress: { ...user.primaryEmailAddress, emailAddress: "other@example.test" },
          },
        ],
      },
    ]) {
      clerk.users.getUserList.mockResolvedValueOnce(match);
      await expect(lookupTeacher(email)).rejects.toThrow(DistrictError);
    }
    clerk.users.getUserList.mockResolvedValueOnce({ totalCount: 1, data: [user] });
    const { account } = await lookupTeacher(email);
    expect(account).toMatchObject({ source: null, workspaceId: null });
    await changeDistrictMembership(actor, {
      ...account!,
      destination: district,
      confirmation: district.name,
    });
    await expect(
      changeDistrictMembership(actor, { ...account!, destination: district, confirmation: district.name })
    ).rejects.toThrow();
    const assigned = await prisma.workspace.findFirstOrThrow({ where: { districtId: district.id } });
    const personal = await move(assigned.id, district, null);
    expect(personal).toMatchObject({
      teacherProfileId: assigned.teacherProfileId,
      districtId: null,
      closedAt: null,
    });
  });

  it("never admits an assignment missed by simultaneous district termination", async () => {
    const district = await createDistrict(actor, "Simultaneous");
    const personal = await fixture("racing", 14);
    const input = await request(district, "TERMINATE");
    const outcomes = await Promise.allSettled([
      mutateDistrict(actor, input, "TERMINATE"),
      move(personal.workspaceId, null, district),
    ]);
    expect(outcomes.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    const { terminatedAt, members } = await districtDetails(district.id);
    expect(members).toHaveLength(terminatedAt ? 0 : 1);
    expect(
      await prisma.workspace.count({ where: { teacherProfileId: personal.teacherProfileId, closedAt: null } })
    ).toBe(1);
    expect(await prisma.evidencePhoto.count({ where: { workspaceId: personal.workspaceId } })).toBe(1);
  });

  it("rolls back termination with the active assignment, historical records and photos intact", async () => {
    const district = await createDistrict(actor, "Retain");
    const a = await fixture("retained", 15, district);
    await move(a.workspaceId, district, null);
    const b = await fixture("active", 16, district);
    const input = await request(district, "TERMINATE");
    await prisma.$executeRaw`ALTER TABLE "DistrictActionAudit" ADD CONSTRAINT fail_termination
      CHECK (action <> 'TERMINATE' OR outcome <> 'SUCCEEDED') NOT VALID`;
    try {
      await expect(mutateDistrict(actor, input, "TERMINATE")).rejects.toThrow();
      expect(await reviewDistrict(actor, district.id)).toMatchObject({
        activeCount: 1,
        counts: { evidencePhotoCount: 2 },
      });
      expect(
        await prisma.workspace.findFirst({ where: { teacherProfileId: b.teacherProfileId, closedAt: null } })
      ).toMatchObject({ id: b.workspaceId, districtId: district.id });
      await expect(mutateDistrict(actor, input, "TERMINATE")).rejects.toThrow();
    } finally {
      await prisma.$executeRaw`ALTER TABLE "DistrictActionAudit" DROP CONSTRAINT fail_termination`;
    }
    await mutateDistrict(actor, await request(district, "TERMINATE"), "TERMINATE");
    expect(await prisma.workspace.count({ where: { districtId: district.id } })).toBe(0);
  });

  it("paginates audit history by district and leaves no active invitation when delivery fails", async () => {
    vi.stubEnv("CLASSTRACE_APP_ORIGIN", "https://classtrace.test");
    const district = await createDistrict(actor, "History pages");
    const other = await createDistrict(actor, "Other history");
    const email = "new@example.test";
    clerk.invitations.createInvitation.mockRejectedValueOnce(new Error("Unavailable"));
    await expect(inviteTeacher(actor, district.id, district.name, email)).rejects.toThrow();
    expect((await districtDetails(district.id)).invitations).toHaveLength(0);
    clerk.invitations.createInvitation.mockResolvedValueOnce({ id: "ticket2" });
    await inviteTeacher(actor, district.id, district.name, email);
    const { id } = (await districtDetails(district.id)).invitations[0];
    clerk.invitations.revokeInvitation.mockRejectedValueOnce(new Error("Unavailable"));
    expect(await cancelInvitation(actor, district.id, id)).toBe(false);
    expect((await districtDetails(district.id)).invitations).toHaveLength(0);
    for (let index = 0; index < 24; index++) await reviewDistrict(actor, district.id);
    const first = await districtHistory(district.id);
    expect(first.entries).toHaveLength(25);
    const second = await districtHistory(district.id, first.next);
    expect(second.entries).toHaveLength(3);
    expect(second.entries.some((row) => row.action === "INVITE" && row.outcome === "FAILED")).toBe(true);
    expect(new Set([...first.entries, ...second.entries].map((row) => row.id)).size).toBe(28);
    expect((await districtHistory(other.id)).entries).toHaveLength(1);
    expect(JSON.stringify(second)).not.toContain(email);
    vi.unstubAllEnvs();
  });

  it("exports whole member folders without needing a teacher session, then purges only those records", async () => {
    const district = await createDistrict(actor, "Export");
    const other = await createDistrict(actor, "Outside");
    const a = await fixture("member_a", 3, district);
    const b = await fixture("member_b", 4, district);
    const outsider = await fixture("other", 5, other);
    const independent = await fixture("independent", 6);
    expect(await readWorkspaceExport(a)).toBeNull();
    expect(await readDistrictMemberExport({ ...outsider, districtId: district.id })).toBeNull();
    const review = await reviewDistrict(actor, district.id);
    expect(review.counts).toEqual({
      classGroupCount: 2,
      rosterStudentCount: 2,
      evidenceRecordCount: 2,
      evidencePhotoCount: 2,
    });
    expect(JSON.stringify(review)).not.toMatch(/Mary|Reviewed|private_/);
    const input = { districtId: district.id, previewId: review.previewId, confirmation: "EXPORT Export" };
    const { stream } = await exportDistrict(actor, input);
    const data = Buffer.from(await new Response(stream).arrayBuffer());
    const files = unzip(data);
    const manifest = JSON.parse(files.get("manifest.json")!.toString());
    expect(manifest.district.id).toBe(district.id);
    expect(manifest.counts).toEqual(review.counts);
    expect(manifest.workspaces).toHaveLength(2);
    for (const member of [a, b]) {
      const index = review.workspaceIds.indexOf(member.workspaceId);
      const { folder, workspaceId } = manifest.workspaces[index];
      expect(workspaceId).toBe(member.workspaceId);
      const json = JSON.parse(files.get(folder + "/workspace.json")!.toString());
      expect(json.districtId).toBe(district.id);
      expect(json.evidenceRecords).toEqual([JSON.parse(JSON.stringify(member.evidence))]);
      expect(files.get(folder + "/" + json.evidencePhotos[0].path)).toEqual(member.bytes);
      expect(files.has(folder + "/students.csv")).toBe(true);
    }
    expect(data.toString()).not.toMatch(/Reviewed other|Reviewed independent|private_/);
    const deletion = { ...input, confirmation: "DELETE Export" };
    expect(await deleteDistrictData(actor, deletion)).toEqual(review.counts);
    await expect(deleteDistrictData(actor, deletion)).rejects.toThrow();
    for (const member of [a, b, outsider, independent]) {
      const remaining = [a, b].includes(member) ? 0 : 1;
      const stored = await prisma.workspace.findUniqueOrThrow({
        where: { id: member.workspaceId },
        include: { _count: true },
      });
      expect(stored.teacherProfileId).toBe(member.teacherProfileId);
      if (!remaining) expect(stored.districtId).toBe(district.id);
      expect(stored._count).toEqual({
        classGroups: remaining,
        rosterStudents: remaining,
        evidenceRecords: remaining,
        evidencePhotos: remaining,
      });
    }
    const audits = await prisma.districtActionAudit.findMany({
      where: { districtId: district.id, action: { in: ["EXPORT", "DELETE_DATA"] } },
    });
    expect(audits).toHaveLength(2);
    for (const audit of audits) {
      expect(audit).toMatchObject({
        ...review.counts,
        outcome: "SUCCEEDED",
        operatorClerkUserId: actor.clerkUserId,
        completedAt: expect.any(Date),
        workspaceIds: review.workspaceIds,
      });
    }
    expect(JSON.stringify(audits)).not.toMatch(/Mary|Reviewed|private_/);
  });

  it("reviews and deletes records beyond a scope page", async () => {
    const district = await createDistrict(actor, "History");
    const member = await fixture("history", 11, district);
    await prisma.evidenceRecord.createMany({
      data: Array.from({ length: 1000 }, () => ({
        workspaceId: member.workspaceId,
        rosterStudentId: member.evidence.rosterStudentId,
        evidenceNote: "Reviewed",
        validatedAt: new Date(),
      })),
    });
    const counts = await deleteDistrictData(actor, await request(district));
    expect(counts.evidenceRecordCount).toBe(1001);
    expect((await reviewDistrict(actor, district.id)).counts.evidenceRecordCount).toBe(0);
  });

  it("rejects empty, expired, foreign, incorrect and stale reviews, including same-size edits", async () => {
    const district = await createDistrict(actor, "Review");
    await expect(exportDistrict(actor, await request(district, "EXPORT"))).rejects.toThrow(DistrictError);
    const member = await fixture("review", 7, district);
    const input = await request(district);
    await expect(deleteDistrictData({ clerkUserId: "other" }, input)).rejects.toThrow(DistrictError);
    await expect(deleteDistrictData(actor, { ...input, districtId: "other" })).rejects.toThrow(DistrictError);
    await expect(deleteDistrictData(actor, { ...input, confirmation: "DELETE Other" })).rejects.toThrow(
      DistrictError
    );
    const expired = await request(district);
    await prisma.districtActionAudit.update({
      where: { id: expired.previewId },
      data: { createdAt: new Date(0) },
    });
    await expect(deleteDistrictData(actor, expired)).rejects.toThrow(DistrictError);
    const stale = await request(district);
    await prisma.evidenceRecord.update({
      where: { id: member.evidence.id },
      data: { evidenceNote: "Changed" },
    });
    await expect(deleteDistrictData(actor, stale)).rejects.toThrow(DistrictError);
    expect(await prisma.evidencePhoto.count({ where: { workspaceId: member.workspaceId } })).toBe(1);
  });

  it("records failed and interrupted streams and never completes an archive after unlinking", async () => {
    const district = await createDistrict(actor, "Stream");
    const member = await fixture("stream", 8, district);
    const input = await request(district, "EXPORT");
    await expect(exportDistrict(actor, { ...input, confirmation: "" })).rejects.toThrow(DistrictError);
    const first = await exportDistrict(actor, input);
    await first.stream.cancel();
    const second = await exportDistrict(actor, input);
    const reader = second.stream.getReader();
    await reader.read();
    await move(member.workspaceId, district, null);
    await expect(
      (async () => {
        while (!(await reader.read()).done) {
          /* drain */
        }
      })()
    ).rejects.toThrow("interrupted");
    expect(
      await prisma.districtActionAudit.count({
        where: { districtId: district.id, action: "EXPORT", outcome: "FAILED" },
      })
    ).toBe(3);
  });

  it("consumes a deletion review once even under simultaneous requests", async () => {
    const district = await createDistrict(actor, "Concurrent");
    await fixture("concurrent", 12, district);
    const input = await request(district);
    const results = await Promise.allSettled([
      deleteDistrictData(actor, input),
      deleteDistrictData(actor, input),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(
      await prisma.districtActionAudit.count({
        where: { districtId: district.id, action: "DELETE_DATA", outcome: "SUCCEEDED" },
      })
    ).toBe(1);
  });

  it("rolls back every member's deletion if the success audit fails", async () => {
    const district = await createDistrict(actor, "Rollback");
    await fixture("rollback_a", 9, district);
    await fixture("rollback_b", 10, district);
    const input = await request(district);
    await prisma.$executeRaw`ALTER TABLE "DistrictActionAudit" ADD CONSTRAINT fail_success
      CHECK (action <> 'DELETE_DATA' OR outcome <> 'SUCCEEDED') NOT VALID`;
    try {
      await expect(deleteDistrictData(actor, input)).rejects.toThrow();
      expect((await reviewDistrict(actor, district.id)).counts.evidencePhotoCount).toBe(2);
      expect(
        await prisma.districtActionAudit.findUnique({
          where: { deletionPreviewId: input.previewId },
        })
      ).toMatchObject({ outcome: "FAILED" });
    } finally {
      await prisma.$executeRaw`ALTER TABLE "DistrictActionAudit" DROP CONSTRAINT fail_success`;
    }
  });
});
