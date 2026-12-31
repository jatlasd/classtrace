import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentWorkspace: vi.fn(),
  read: vi.fn(),
  save: vi.fn(),
  captureOperationalError: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/get-current-workspace", () => ({
  getCurrentWorkspace: mocks.getCurrentWorkspace,
  CurrentWorkspaceError: class extends Error {},
}));
vi.mock("@/lib/drafts/evidence-drafts", () => ({
  readDraftPhotoForWorkspace: mocks.read,
  saveDraftPhotoForWorkspace: mocks.save,
}));
vi.mock("@/lib/monitoring/capture-operational-error", () => ({
  captureOperationalError: mocks.captureOperationalError,
}));

import { INPUT_LIMITS } from "@/lib/validation/input-limits";
import { GET, PUT } from "./route";

const reference = { draftId: "draft_1", photoId: "photo_1" };
const sealed = new Uint8Array(40).fill(1);

function request(
  method: "GET" | "PUT",
  {
    query = "draftId=draft_1&photoId=photo_1",
    body,
    headers,
  }: {
    query?: string;
    body?: BodyInit;
    headers?: Record<string, string>;
  } = {}
): Request {
  return new Request(`https://classtrace.test/app/drafts/photo?${query}`, {
    method,
    headers: {
      "sec-fetch-site": "same-origin",
      "x-classtrace-workspace": "workspace_a",
      ...headers,
    },
    body,
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getCurrentWorkspace.mockResolvedValue({ workspaceId: "workspace_a" });
});

describe("/app/drafts/photo", () => {
  it("returns the sealed bytes from the signed-in workspace, uncached", async () => {
    mocks.read.mockResolvedValue(sealed);
    const response = await GET(request("GET"));
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(sealed);
    expect(response.headers.get("content-type")).toBe("application/octet-stream");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(mocks.read).toHaveBeenCalledExactlyOnceWith("workspace_a", reference);
  });

  it("says when there is no photo to return", async () => {
    mocks.read.mockResolvedValue(null);
    expect((await GET(request("GET"))).status).toBe(404);
  });

  it("saves sealed bytes in the signed-in workspace", async () => {
    mocks.save.mockResolvedValue({ status: "saved" });
    const response = await PUT(request("PUT", { body: sealed }));
    expect(await response.json()).toEqual({ status: "saved" });
    expect(mocks.save).toHaveBeenCalledExactlyOnceWith(
      "workspace_a",
      reference,
      sealed
    );
  });

  it.each([
    ["a JPEG", new Uint8Array(40).fill(0xff)],
    ["a WebP", new TextEncoder().encode("RIFF0000WEBPVP8 ".padEnd(40))],
    ["nothing", undefined],
    ["too much", new Uint8Array(INPUT_LIMITS.sealedPhotoBytes + 1).fill(1)],
  ])("refuses %s", async (_, body) => {
    expect((await PUT(request("PUT", { body }))).status).toBe(400);
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it("refuses a photo without its names", async () => {
    for (const query of ["", "draftId=draft_1", "draftId=draft_1&photoId=a%20b"]) {
      expect((await GET(request("GET", { query }))).status).toBe(400);
      expect((await PUT(request("PUT", { query, body: sealed }))).status).toBe(400);
    }
  });

  it("refuses another site and a page opened for another teacher", async () => {
    const isolation = [
      [{ "sec-fetch-site": "cross-site" }, 403],
      [{ "x-classtrace-workspace": "workspace_b" }, 409],
    ] as const;
    for (const [headers, status] of isolation) {
      expect((await GET(request("GET", { headers }))).status).toBe(status);
      const save = await PUT(request("PUT", { headers, body: sealed }));
      expect(save.status).toBe(status);
    }
    expect(mocks.read).not.toHaveBeenCalled();
    expect(mocks.save).not.toHaveBeenCalled();
  });
});
