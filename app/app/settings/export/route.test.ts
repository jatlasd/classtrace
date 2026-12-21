import { unzip } from "@/lib/export/zip-test-helper";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentWorkspace: vi.fn(),
  findFirst: vi.fn(),
  classes: vi.fn(),
  students: vi.fn(),
  records: vi.fn(),
  photos: vi.fn(),
  findMany: vi.fn(),
  captureOperationalError: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/get-current-workspace", () => ({
  getCurrentWorkspace: mocks.getCurrentWorkspace,
  CurrentWorkspaceError: class extends Error {},
}));
vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    $transaction: (read: (tx: unknown) => Promise<unknown>) =>
      read({
        workspace: { findFirst: mocks.findFirst },
        classGroup: { findMany: mocks.classes },
        rosterStudent: { findMany: mocks.students },
        evidenceRecord: { findMany: mocks.records },
        evidencePhoto: { findMany: mocks.photos },
      }),
    evidencePhoto: { findMany: mocks.findMany },
  },
}));
vi.mock("@/lib/monitoring/capture-operational-error", () => ({
  captureOperationalError: mocks.captureOperationalError,
}));

import { CurrentWorkspaceError } from "@/lib/auth/get-current-workspace";
import { POST } from "./route";

const origin = "https://classtrace.test";
const workspace = {
  id: "workspace-a", teacherProfileId: "teacher-a", name: "Private workspace",
  classGroups: [], rosterStudents: [], evidenceRecords: [], evidencePhotos: [],
};

function request(site = "same-origin") {
  return new Request(origin + "/app/settings/export?workspaceId=workspace-b", {
    method: "POST",
    headers: { "sec-fetch-site": site },
    body: "workspaceId=workspace-b&teacherProfileId=teacher-b",
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getCurrentWorkspace.mockResolvedValue({
    workspaceId: workspace.id, teacherProfileId: workspace.teacherProfileId,
    clerkUserId: "private-account",
  });
  mocks.findFirst.mockResolvedValue(workspace);
  mocks.classes.mockResolvedValue([]);
  mocks.students.mockResolvedValue([]);
  mocks.records.mockResolvedValue([]);
  mocks.photos.mockResolvedValue([]);
});

describe("POST workspace export", () => {
  it("ignores browser identifiers and returns a complete private ZIP for an empty workspace", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/zip");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-disposition")).toMatch(
      /^attachment; filename="classtrace-workspace-\d{4}-\d{2}-\d{2}\.zip"$/
    );
    const { where, select } = mocks.findFirst.mock.calls[0][0];
    expect(where).toMatchObject({ id: workspace.id, teacherProfileId: workspace.teacherProfileId });
    for (const query of [mocks.classes, mocks.students, mocks.records, mocks.photos]) {
      expect(query.mock.calls[0][0].where).toEqual({ workspaceId: workspace.id });
    }
    expect(mocks.photos.mock.calls[0][0].select).not.toHaveProperty("imageData");
    expect(select.teacherProfile.select).not.toHaveProperty("clerkUserId");
    const files = unzip(Buffer.from(await response.arrayBuffer()));
    expect([...files.keys()]).toEqual([
      "README.txt", "manifest.json", "workspace.json", "classes.csv", "students.csv", "evidence.csv",
    ]);
    expect(JSON.parse(files.get("workspace.json")!.toString())).toEqual(workspace);
    expect(JSON.parse(files.get("manifest.json")!.toString())).toEqual({
      format: "classtrace-workspace", version: 1, workspaceId: workspace.id,
      exportedAt: expect.stringMatching(/Z$/),
      counts: { classGroups: 0, rosterStudents: 0, evidenceRecords: 0, evidencePhotos: 0 },
    });
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it.each(["cross-site", "same-site", "none"])("blocks %s posts before authentication", async (site) => {
    expect((await POST(request(site))).status).toBe(403);
    expect(mocks.getCurrentWorkspace).not.toHaveBeenCalled();
  });

  it.each(["AUTH_REQUIRED", "BETA_AGREEMENT_REQUIRED"] as const)("fails closed for %s", async (code) => {
    mocks.getCurrentWorkspace.mockRejectedValue(new CurrentWorkspaceError(code, "private"));
    const response = await POST(request());
    expect(response.status).toBe(403);
    expect(await response.text()).not.toContain("private");
    expect(mocks.findFirst).not.toHaveBeenCalled();
    expect(mocks.captureOperationalError).not.toHaveBeenCalled();
  });

  it("denies a missing or mismatched owner", async () => {
    mocks.findFirst.mockResolvedValue(null);
    expect((await POST(request())).status).toBe(403);
    expect(mocks.records).not.toHaveBeenCalled();
    expect(mocks.photos).not.toHaveBeenCalled();
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it("returns a fixed recovery location on failure without exposing diagnostics", async () => {
    mocks.findFirst.mockRejectedValue(new Error("private"));
    const response = await POST(request());
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/app/settings?exportError=1#export");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.text()).toBe("");
  });

  const photos = Array.from({ length: 10 }, (_, i) => ({
    id: "../photo-" + i, evidenceRecordId: "record-" + i, workspaceId: workspace.id,
    contentType: "image/webp", byteSize: 2, width: 1, height: 1, createdAt: new Date(),
  }));

  it("streams multiple scoped batches with stable paths and byte-exact photo associations", async () => {
    mocks.photos.mockResolvedValue(photos);
    mocks.records.mockResolvedValue(photos.map((photo) => ({
      id: photo.evidenceRecordId, tags: [], validatedAt: new Date(), evidenceDate: new Date(),
    })));
    mocks.findMany.mockImplementation(({ where }) => {
      expect(where.workspaceId).toBe(workspace.id);
      expect(where.workspace).toEqual({ teacherProfileId: workspace.teacherProfileId, closedAt: null });
      return photos.map((photo, i) => ({ ...photo, imageData: Uint8Array.of(255, i) }))
        .filter((row) => where.id.in.includes(row.id)).reverse();
    });
    const response = await POST(request());
    expect(mocks.findMany).not.toHaveBeenCalled();
    const files = unzip(Buffer.from(await response.arrayBuffer()));
    expect(mocks.findMany).toHaveBeenCalledTimes(2);
    const json = JSON.parse(files.get("workspace.json")!.toString());
    const manifest = JSON.parse(files.get("manifest.json")!.toString());
    expect(manifest.counts).toMatchObject({ evidenceRecords: 10, evidencePhotos: 10 });
    photos.forEach((photo, index) => {
      const saved = json.evidencePhotos[index];
      expect(saved.id).toBe(photo.id);
      expect(saved.path).toMatch(/^photos\/\d+\.webp$/);
      expect(files.get(saved.path)).toEqual(Buffer.from([255, index]));
    });
  });

  it("stops work on cancellation", async () => {
    mocks.photos.mockResolvedValue(photos);
    const response = await POST(request());
    await response.body!.cancel();
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it("refuses unsupported stored formats before starting the download", async () => {
    mocks.photos.mockResolvedValue([{ ...photos[0], contentType: "text/html" }]);
    expect((await POST(request())).status).toBe(303);
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it("aborts the archive on incomplete photo bytes", async () => {
    mocks.photos.mockResolvedValue(photos);
    mocks.findMany.mockResolvedValue([{ ...photos[0], imageData: Uint8Array.of(255) }]);
    const response = await POST(request());
    await expect(response.arrayBuffer()).rejects.toThrow("Workspace download interrupted");
    expect(mocks.captureOperationalError).toHaveBeenCalledWith("workspace.export", expect.any(Error));
  });
});
