import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  redirect: vi.fn((href: string) => {
    throw new Error(`redirect:${href}`);
  }),
  hasAcceptedCurrentBetaAgreement: vi.fn(),
  teacherProfileUpsert: vi.fn(),
  workspaceFind: vi.fn(),
  workspaceCreate: vi.fn(),
  currentUser: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth, currentUser: mocks.currentUser }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/beta-agreement/beta-agreement", () => ({
  hasAcceptedCurrentBetaAgreement: mocks.hasAcceptedCurrentBetaAgreement,
}));
vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    teacherProfile: { upsert: mocks.teacherProfileUpsert },
    workspace: { findFirst: mocks.workspaceFind, create: mocks.workspaceCreate },
  },
}));

import {
  CurrentWorkspaceError,
  getCurrentAppWorkspace,
  getCurrentWorkspace,
  getProvisionedCurrentWorkspace,
} from "@/lib/auth/get-current-workspace";
import { getSafeOperationStage } from "@/lib/monitoring/safe-error-diagnostic";

const workspaceCreatedAt = new Date("2026-06-01T12:00:00.000Z");

describe("getCurrentWorkspace", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.hasAcceptedCurrentBetaAgreement.mockResolvedValue(true);
  });

  it("rejects unauthenticated access before touching app data", async () => {
    mocks.auth.mockResolvedValue({ userId: null });

    await expect(getCurrentWorkspace()).rejects.toMatchObject({
      name: "CurrentWorkspaceError",
      code: "AUTH_REQUIRED",
    } satisfies Partial<CurrentWorkspaceError>);
    expect(mocks.teacherProfileUpsert).not.toHaveBeenCalled();
    expect(mocks.workspaceFind).not.toHaveBeenCalled();
    expect(mocks.hasAcceptedCurrentBetaAgreement).not.toHaveBeenCalled();
  });

  it("resolves one app-owned teacher profile and personal workspace", async () => {
    mocks.auth.mockResolvedValue({ userId: "clerk_user_1" });
    mocks.teacherProfileUpsert.mockResolvedValue({ id: "teacher_1" });
    mocks.workspaceFind.mockResolvedValue({
      id: "workspace_1",
      createdAt: workspaceCreatedAt,
    });

    const workspace = await getCurrentWorkspace();

    expect(mocks.teacherProfileUpsert).toHaveBeenCalledWith({
      where: { clerkUserId: "clerk_user_1" },
      update: {},
      create: { clerkUserId: "clerk_user_1", displayName: "Teacher" },
      select: { id: true },
    });
    expect(mocks.workspaceFind).toHaveBeenCalledWith({
      where: { teacherProfileId: "teacher_1", closedAt: null },
      select: { id: true, createdAt: true, district: { select: { name: true } } },
    });
    expect(workspace).toEqual({
      clerkUserId: "clerk_user_1",
      teacherProfileId: "teacher_1",
      workspaceId: "workspace_1",
      workspaceCreatedAt,
    });
    expect(mocks.hasAcceptedCurrentBetaAgreement).toHaveBeenCalledWith(
      "teacher_1"
    );
  });

  it("creates an independent workspace on ordinary first use and never consults email domains", async () => {
    mocks.auth.mockResolvedValue({ userId: "teacher" });
    mocks.teacherProfileUpsert.mockResolvedValue({ id: "profile" });
    mocks.workspaceFind.mockResolvedValue(null);
    mocks.currentUser.mockResolvedValue({ id: "teacher", publicMetadata: {}, primaryEmailAddress: {
      emailAddress: "teacher@district.test", verification: { status: "verified" },
    } });
    mocks.workspaceCreate.mockResolvedValue({ id: "personal", createdAt: workspaceCreatedAt, district: null });
    expect((await getCurrentWorkspace()).workspaceId).toBe("personal");
    expect(mocks.workspaceCreate).toHaveBeenCalledWith(expect.objectContaining({ data: { teacherProfileId: "profile" } }));
  });

  it("picks up assignment changes on subsequent requests without provisioning or switching identity", async () => {
    mocks.auth.mockResolvedValue({ userId: "teacher" });
    mocks.teacherProfileUpsert.mockResolvedValue({ id: "profile" });
    mocks.workspaceFind.mockResolvedValueOnce({ id: "first", createdAt: workspaceCreatedAt, district: { name: "First" } })
      .mockResolvedValueOnce({ id: "second", createdAt: workspaceCreatedAt, district: { name: "Second" } });
    expect(await getCurrentWorkspace()).toMatchObject({ workspaceId: "first", districtName: "First" });
    expect(await getCurrentWorkspace()).toMatchObject({ workspaceId: "second", districtName: "Second" });
    expect(mocks.workspaceCreate).not.toHaveBeenCalled();
    expect(mocks.currentUser).not.toHaveBeenCalled();
  });

  it("does not conceal database failures as authentication errors", async () => {
    mocks.auth.mockResolvedValue({ userId: "clerk_user_1" });
    mocks.teacherProfileUpsert.mockRejectedValue(
      new Error("database unavailable")
    );

    const error = await getCurrentWorkspace().catch((caught) => caught);

    expect(error).toMatchObject({ message: "database unavailable" });
    expect(getSafeOperationStage(error)).toBe("workspace.resolve");
    expect(mocks.teacherProfileUpsert).toHaveBeenCalledTimes(1);
  });

  it("retries provisioning when another request creates the teacher profile", async () => {
    mocks.auth.mockResolvedValue({ userId: "clerk_user_1" });
    mocks.teacherProfileUpsert
      .mockRejectedValueOnce({ code: "P2002" })
      .mockResolvedValueOnce({ id: "teacher_1" });
    mocks.workspaceFind.mockResolvedValue({
      id: "workspace_1",
      createdAt: workspaceCreatedAt,
    });

    await expect(getCurrentWorkspace()).resolves.toEqual({
      clerkUserId: "clerk_user_1",
      teacherProfileId: "teacher_1",
      workspaceId: "workspace_1",
      workspaceCreatedAt,
    });
    expect(mocks.teacherProfileUpsert).toHaveBeenCalledTimes(2);
    expect(mocks.workspaceFind).toHaveBeenCalledTimes(1);
  });

  it("retries the full sequence when another request creates the workspace", async () => {
    mocks.auth.mockResolvedValue({ userId: "clerk_user_1" });
    mocks.teacherProfileUpsert.mockResolvedValue({ id: "teacher_1" });
    mocks.workspaceFind
      .mockRejectedValueOnce({ code: "P2002" })
      .mockResolvedValueOnce({
        id: "workspace_1",
        createdAt: workspaceCreatedAt,
      });

    await expect(getCurrentWorkspace()).resolves.toEqual({
      clerkUserId: "clerk_user_1",
      teacherProfileId: "teacher_1",
      workspaceId: "workspace_1",
      workspaceCreatedAt,
    });
    expect(mocks.teacherProfileUpsert).toHaveBeenCalledTimes(2);
    expect(mocks.workspaceFind).toHaveBeenCalledTimes(2);
  });

  it("survives first-use races on both the teacher profile and the workspace", async () => {
    mocks.auth.mockResolvedValue({ userId: "clerk_user_1" });
    mocks.teacherProfileUpsert
      .mockRejectedValueOnce({ code: "P2002" })
      .mockResolvedValue({ id: "teacher_1" });
    mocks.workspaceFind
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "workspace_1", createdAt: workspaceCreatedAt, district: null });
    mocks.currentUser.mockResolvedValue(null);
    mocks.workspaceCreate.mockRejectedValueOnce({ code: "P2002" });

    await expect(getCurrentWorkspace()).resolves.toMatchObject({ workspaceId: "workspace_1" });
    expect(mocks.teacherProfileUpsert).toHaveBeenCalledTimes(3);
    expect(mocks.workspaceCreate).toHaveBeenCalledTimes(1);
  });

  it("stops after three attempts when the unique constraint failure continues", async () => {
    mocks.auth.mockResolvedValue({ userId: "clerk_user_1" });
    mocks.teacherProfileUpsert.mockRejectedValue({ code: "P2002" });

    await expect(getCurrentWorkspace()).rejects.toMatchObject({ code: "P2002" });
    expect(mocks.teacherProfileUpsert).toHaveBeenCalledTimes(3);
    expect(mocks.workspaceFind).not.toHaveBeenCalled();
  });

  it("allows the acknowledgement boundary to provision without prior acceptance", async () => {
    mocks.auth.mockResolvedValue({ userId: "clerk_user_1" });
    mocks.teacherProfileUpsert.mockResolvedValue({ id: "teacher_1" });
    mocks.workspaceFind.mockResolvedValue({
      id: "workspace_1",
      createdAt: workspaceCreatedAt,
    });
    mocks.hasAcceptedCurrentBetaAgreement.mockResolvedValue(false);

    await expect(getProvisionedCurrentWorkspace()).resolves.toEqual({
      clerkUserId: "clerk_user_1",
      teacherProfileId: "teacher_1",
      workspaceId: "workspace_1",
      workspaceCreatedAt,
    });
    expect(mocks.hasAcceptedCurrentBetaAgreement).not.toHaveBeenCalled();
  });

  it("rejects teacher-product access without the current agreement", async () => {
    mocks.auth.mockResolvedValue({ userId: "clerk_user_1" });
    mocks.teacherProfileUpsert.mockResolvedValue({ id: "teacher_1" });
    mocks.workspaceFind.mockResolvedValue({
      id: "workspace_1",
      createdAt: workspaceCreatedAt,
    });
    mocks.hasAcceptedCurrentBetaAgreement.mockResolvedValue(false);

    await expect(getCurrentWorkspace()).rejects.toMatchObject({
      name: "CurrentWorkspaceError",
      code: "BETA_AGREEMENT_REQUIRED",
    } satisfies Partial<CurrentWorkspaceError>);
  });

  it("redirects app routes to the acknowledgement flow when acceptance is missing", async () => {
    mocks.auth.mockResolvedValue({ userId: "clerk_user_1" });
    mocks.teacherProfileUpsert.mockResolvedValue({ id: "teacher_1" });
    mocks.workspaceFind.mockResolvedValue({
      id: "workspace_1",
      createdAt: workspaceCreatedAt,
    });
    mocks.hasAcceptedCurrentBetaAgreement.mockResolvedValue(false);

    await expect(getCurrentAppWorkspace()).rejects.toThrow(
      "redirect:/beta-acknowledgements"
    );
    expect(mocks.redirect).toHaveBeenCalledWith("/beta-acknowledgements");
  });
});
