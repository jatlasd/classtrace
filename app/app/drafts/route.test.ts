import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentWorkspace: vi.fn(),
  list: vi.fn(),
  save: vi.fn(),
  discard: vi.fn(),
  replaceKey: vi.fn(),
  captureOperationalError: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/get-current-workspace", () => ({
  getCurrentWorkspace: mocks.getCurrentWorkspace,
  CurrentWorkspaceError: class extends Error {},
}));
vi.mock("@/lib/drafts/evidence-drafts", () => ({
  listDraftsForWorkspace: mocks.list,
  saveDraftForWorkspace: mocks.save,
  discardDraftForWorkspace: mocks.discard,
  replaceDraftKeyForWorkspace: mocks.replaceKey,
}));
vi.mock("@/lib/monitoring/capture-operational-error", () => ({
  captureOperationalError: mocks.captureOperationalError,
}));

import { CurrentWorkspaceError } from "@/lib/auth/get-current-workspace";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";
import { DELETE, GET, POST, PUT } from "./route";

const SEALED = `v1.${"A".repeat(2_768)}`;

const saveRequest = {
  id: "draft_1",
  revision: 0,
  writeId: "write_1",
  keyId: "key_1",
  photoId: null,
  ageMs: 1_200,
  content: SEALED,
};

function request(
  method: string,
  body?: unknown,
  headers: Record<string, string> = {}
): Request {
  return new Request("https://classtrace.test/app/drafts", {
    method,
    headers: {
      "sec-fetch-site": "same-origin",
      "x-classtrace-workspace": "workspace_a",
      ...headers,
    },
    body: typeof body === "string" || !body ? (body as string) : JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getCurrentWorkspace.mockResolvedValue({ workspaceId: "workspace_a" });
});

describe("/app/drafts", () => {
  it("lists only the signed-in teacher's drafts, uncached", async () => {
    mocks.list.mockResolvedValue({ drafts: [], ended: [] });
    const response = await GET(request("GET"));

    expect(await response.json()).toEqual({ drafts: [], ended: [] });
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(mocks.list).toHaveBeenCalledExactlyOnceWith("workspace_a");
  });

  it("saves and deletes in the signed-in workspace, whatever the body claims", async () => {
    mocks.save.mockResolvedValue({ status: "saved", revision: 1, expiresAt: 9 });
    mocks.discard.mockResolvedValue({ status: "ended", as: "discarded" });

    const saved = await PUT(
      request("PUT", { ...saveRequest, workspaceId: "workspace_b" })
    );
    expect(await saved.json()).toEqual({
      status: "saved",
      revision: 1,
      expiresAt: 9,
    });
    expect(mocks.save).toHaveBeenCalledExactlyOnceWith("workspace_a", saveRequest);

    const deleted = await DELETE(
      request("DELETE", { id: "draft_1", revision: 1, workspaceId: "workspace_b" })
    );
    expect(await deleted.json()).toEqual({ status: "ended", as: "discarded" });
    expect(mocks.discard).toHaveBeenCalledExactlyOnceWith("workspace_a", {
      id: "draft_1",
      revision: 1,
    });
  });

  it("passes on nothing it was not asked for", async () => {
    mocks.save.mockResolvedValue({ status: "saved", revision: 1, expiresAt: 9 });
    await PUT(request("PUT", { ...saveRequest, rosterStudentId: "student_mary" }));
    expect(mocks.save).toHaveBeenCalledExactlyOnceWith("workspace_a", saveRequest);
  });

  it("names or replaces the draft code by its label", async () => {
    mocks.replaceKey.mockResolvedValue({ keyId: "key_1" });
    const key = { from: null, to: "key_1", deleteDrafts: false };
    const named = await POST(request("POST", key));
    expect(await named.json()).toEqual({ keyId: "key_1" });
    expect(mocks.replaceKey).toHaveBeenCalledExactlyOnceWith("workspace_a", key);
    for (const body of [
      { to: "key_1", deleteDrafts: false },
      { from: null, to: "", deleteDrafts: false },
      // Deleting drafts is never assumed.
      { from: "key_0", to: "key_1" },
    ]) {
      expect((await POST(request("POST", body))).status).toBe(400);
    }
    expect(mocks.replaceKey).toHaveBeenCalledOnce();
  });

  it("refuses a page that was opened for another teacher", async () => {
    const response = await PUT(
      request("PUT", saveRequest, { "x-classtrace-workspace": "workspace_b" })
    );
    expect(response.status).toBe(409);
    expect(await response.json()).toBeNull();
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it("refuses other sites before looking anyone up", async () => {
    for (const [handler, method] of [
      [GET, "GET"],
      [PUT, "PUT"],
      [POST, "POST"],
      [DELETE, "DELETE"],
    ] as const) {
      const body = method === "GET" ? undefined : saveRequest;
      const response = await handler(
        request(method, body, { "sec-fetch-site": "cross-site" })
      );
      expect(response.status).toBe(403);
    }
    expect(mocks.getCurrentWorkspace).not.toHaveBeenCalled();
  });

  it("refuses a signed-out request without reporting it", async () => {
    mocks.getCurrentWorkspace.mockRejectedValue(
      new (CurrentWorkspaceError as unknown as new () => Error)()
    );
    expect((await GET(request("GET"))).status).toBe(403);
    expect(mocks.captureOperationalError).not.toHaveBeenCalled();
  });

  it.each([
    ["text that is not JSON", "{"],
    ["no draft ID", { ...saveRequest, id: "" }],
    ["a malformed revision", { ...saveRequest, revision: -1 }],
    ["no write ID", { ...saveRequest, writeId: null }],
    ["no age", { ...saveRequest, ageMs: "1" }],
    ["a malformed photo ID", { ...saveRequest, photoId: "Mary at recess" }],
    ["no key", { ...saveRequest, keyId: undefined }],
    ["a readable draft", { ...saveRequest, content: { rawNote: "Hi" } }],
    ["readable text", { ...saveRequest, content: "@Mary solved it" }],
    ["too much data", "a".repeat(INPUT_LIMITS.draftRequestJson + 1)],
  ])("refuses to save %s", async (_, body) => {
    expect((await PUT(request("PUT", body))).status).toBe(400);
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it("reports a failure without its content", async () => {
    const failure = new Error("Database unavailable");
    mocks.save.mockRejectedValue(failure);
    const response = await PUT(request("PUT", saveRequest));

    expect(response.status).toBe(500);
    expect(await response.text()).toBe("null");
    expect(mocks.captureOperationalError).toHaveBeenCalledExactlyOnceWith(
      "draft.save",
      failure
    );
  });
});
