import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  read: vi.fn(),
  change: vi.fn(),
  remove: vi.fn(),
  create: vi.fn(),
  other: vi.fn(),
  download: vi.fn(),
  revalidate: vi.fn(),
  list: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("hidden");
  },
}));
vi.mock("@/lib/monitoring/capture-operational-error", () => ({ captureOperationalError: vi.fn() }));
vi.mock("@/lib/operator/districts", () => ({
  DistrictError: class extends Error {},
  createDistrict: mocks.create,
  reviewDistrict: mocks.read,
  listDistricts: mocks.list,
  deleteDistrictData: mocks.remove,
  mutateDistrict: mocks.other,
  renameDistrict: mocks.other,
}));
vi.mock("@/lib/operator/district-membership", () => ({
  changeDistrictMembership: mocks.change,
  check: (value: unknown) => {
    if (!value) throw new Error();
  },
}));
vi.mock("@/lib/operator/district-teachers", () => ({
  districtDetails: mocks.other,
  districtHistory: mocks.other,
  lookupTeacher: mocks.other,
  inviteTeacher: mocks.other,
  cancelInvitation: mocks.other,
  revokeInvitations: mocks.other,
}));
vi.mock("@/lib/operator/district-export", () => ({ exportDistrict: mocks.download }));

import DistrictPage from "@/app/operator/districts/page";
import { POST } from "@/app/operator/districts/export/route";
import {
  cancelInvitationAction,
  lookupTeacherAction,
  inviteTeacherAction,
  districtDetailsAction,
  districtHistoryAction,
  districtLifecycleAction,
  renameDistrictAction,
  changeMembershipAction,
  createDistrictAction,
  deleteDistrictDataAction,
  reviewDistrictAction,
} from "./districts";

const change = {
  targetClerkUserId: "teacher",
  workspaceId: "ws",
  source: null,
  destination: { id: "one", name: "First" },
  confirmation: "First",
} as const;
const input = { districtId: "one", previewId: "preview", confirmation: "EXPORT First" };
const deletion = { ...input, confirmation: "DELETE First", operatorClerkUserId: "forged" };
function request(site = "same-origin", fields = input) {
  return new Request("https://example.test/operator/districts/export", {
    method: "POST",
    headers: { "Sec-Fetch-Site": site },
    body: new URLSearchParams(fields),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("CLASSTRACE_OPERATOR_CLERK_USER_IDS", "owner,ordinary");
  vi.stubEnv("CLASSTRACE_DISTRICT_OPERATOR_CLERK_USER_IDS", "owner,extra");
  mocks.auth.mockResolvedValue({ userId: "owner" });
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("district operator boundaries", () => {
  it.each([null, "teacher", "ordinary", "extra"])("blocks %s on every entry point", async (userId) => {
    mocks.auth.mockResolvedValue({ userId });
    await expect(DistrictPage()).rejects.toThrow("hidden");
    for (const action of [
      createDistrictAction("First"),
      changeMembershipAction(change),
      cancelInvitationAction("one", "invite"),
      lookupTeacherAction("teacher@example.test"),
      inviteTeacherAction("one", "First", "teacher@example.test"),
      renameDistrictAction("one", "First", "New"),
      districtDetailsAction("one"),
      districtHistoryAction("one"),
      districtLifecycleAction(input, "TERMINATE"),
      reviewDistrictAction("one"),
      deleteDistrictDataAction(deletion),
    ])
      expect(await action).toMatchObject({ success: false });
    expect((await POST(request())).status).toBe(403);
    for (const operation of [
      mocks.other,
      mocks.list,
      mocks.create,
      mocks.change,
      mocks.read,
      mocks.remove,
      mocks.download,
    ]) {
      expect(operation).not.toHaveBeenCalled();
    }
  });

  it("checks the target identity again before assigning a teacher", async () => {
    mocks.other.mockResolvedValue({ account: { targetClerkUserId: "different" } });
    expect((await changeMembershipAction({ ...change, email: "teacher@example.test" })).success).toBe(false);
    expect(mocks.change).not.toHaveBeenCalled();
  });

  it("disables governance when the additional permission is not configured", async () => {
    vi.stubEnv("CLASSTRACE_DISTRICT_OPERATOR_CLERK_USER_IDS", "");
    expect((await POST(request())).status).toBe(403);
    expect(mocks.download).not.toHaveBeenCalled();
  });

  it("uses the authenticated actor and revalidates after successful deletion", async () => {
    expect(await deleteDistrictDataAction(deletion)).toMatchObject({ success: true });
    expect(mocks.remove).toHaveBeenCalledWith({ clerkUserId: "owner" }, deletion);
    expect(mocks.revalidate).toHaveBeenCalledWith("/app", "layout");
  });

  it("blocks cross-origin requests, extra identifiers and oversized bodies", async () => {
    const extra = { ...input, workspaceId: "injected" };
    for (const req of [
      request("same-site"),
      request("cross-site"),
      request("same-origin", extra),
      request("same-origin", { ...input, confirmation: "x".repeat(4097) }),
    ]) {
      expect((await POST(req)).status).toBe(403);
    }
    expect(mocks.download).not.toHaveBeenCalled();
  });

  it("returns a private attachment for the verified operator", async () => {
    mocks.download.mockResolvedValue({ exportedAt: new Date("2026-12-01"), stream: new Uint8Array([1]) });
    const result = await POST(request());
    expect(mocks.download).toHaveBeenCalledWith({ clerkUserId: "owner" }, input);
    expect(result.headers.get("cache-control")).toBe("private, no-store");
    expect(result.headers.get("content-type")).toBe("application/zip");
    expect(result.headers.get("content-disposition")).toBe(
      'attachment; filename="classtrace-district-2026-12-01.zip"'
    );
  });

  it("never sends thrown diagnostics back to the operator", async () => {
    mocks.remove.mockRejectedValue(new Error("private"));
    mocks.download.mockRejectedValue(new Error("private"));
    expect(JSON.stringify(await deleteDistrictDataAction(deletion))).not.toContain("private");
    expect(mocks.revalidate).not.toHaveBeenCalled();
    const result = await POST(request());
    expect(result.status).toBe(409);
    expect(await result.text()).not.toContain("private");
  });
});
