import { afterEach, describe, expect, it, vi } from "vitest";
import { DRAFT_WORKSPACE_HEADER } from "@/lib/drafts/draft-sync";
import { createDraftTransport } from "@/lib/drafts/draft-transport";
import type { SealedDraft, SealedPhoto } from "@/lib/drafts/sealed-form";

const transport = createDraftTransport("workspace_1");
const request = {
  id: "draft_1",
  revision: 0,
  writeId: "write_1",
  ageMs: 10,
  keyId: "key_1",
  photoId: null,
  content: "v1.AAAA" as SealedDraft,
};

function answerWith(response: Response | Error) {
  const fetch = vi.fn(async () => {
    if (response instanceof Error) throw response;
    return response;
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

describe("draft transport", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("names its workspace, and is never cached or passed on", async () => {
    const saved = { status: "saved", revision: 1, expiresAt: 5 };
    const fetch = answerWith(Response.json(saved));

    expect(await transport.save(request, { keepalive: true })).toEqual(saved);
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      "/app/drafts",
      expect.objectContaining({
        method: "PUT",
        cache: "no-store",
        redirect: "error",
        keepalive: true,
        body: JSON.stringify(request),
        headers: {
          [DRAFT_WORKSPACE_HEADER]: "workspace_1",
          "Content-Type": "application/json",
        },
      })
    );
  });

  it("counts any answer as reachable, and asks for no drafts to find out", async () => {
    const fetch = answerWith(new Response(null, { status: 409 }));
    expect(await transport.isReachable()).toBe(true);
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      "/app/drafts",
      expect.not.objectContaining({ headers: expect.anything() })
    );
    answerWith(new TypeError("Failed to fetch"));
    expect(await transport.isReachable()).toBe(false);
  });

  it("does not ask a closing page to send more than browsers allow", async () => {
    const fetch = answerWith(Response.json({ status: "saved" }));
    const content = `v1.${"A".repeat(70_000)}` as SealedDraft;
    await transport.save({ ...request, content }, { keepalive: true });
    expect(fetch).toHaveBeenCalledWith(
      "/app/drafts",
      expect.objectContaining({ keepalive: false })
    );
  });

  it.each([
    [400, "refused"],
    [403, "unreachable"],
    [409, "other_account"],
    [500, "unreachable"],
  ])("reports a %s answer as %s", async (status, kind) => {
    answerWith(new Response(null, { status }));
    await expect(transport.list()).rejects.toMatchObject({ kind });
  });

  it.each([
    ["no connection", new TypeError("Failed to fetch")],
    ["an answer that was cut short", new Response("{", { status: 200 })],
  ])("treats %s as unreachable, without repeating the content", async (_, answer) => {
    answerWith(answer);
    const error = await transport.save(request).catch((caught: Error) => caught);
    expect(error).toMatchObject({ kind: "unreachable" });
    expect(String(error)).not.toContain("AAAA");
  });

  describe("photos", () => {
    const reference = { draftId: "draft_1", photoId: "photo_1" };
    const photo = new Uint8Array(40).fill(1) as SealedPhoto;

    it("are sent as sealed bytes under their own names", async () => {
      const fetch = answerWith(Response.json({ status: "saved" }));
      expect(await transport.savePhoto(reference, photo)).toEqual({
        status: "saved",
      });
      expect(fetch).toHaveBeenCalledExactlyOnceWith(
        "/app/drafts/photo?draftId=draft_1&photoId=photo_1",
        expect.objectContaining({
          method: "PUT",
          body: photo,
          headers: {
            [DRAFT_WORKSPACE_HEADER]: "workspace_1",
            "Content-Type": "application/octet-stream",
          },
        })
      );
    });

    it("come back as sealed bytes, or not at all", async () => {
      answerWith(new Response(photo));
      expect(await transport.loadPhoto(reference)).toEqual(photo);
      answerWith(new Response(null, { status: 404 }));
      expect(await transport.loadPhoto(reference)).toBeNull();
      answerWith(new Response("not sealed"));
      expect(await transport.loadPhoto(reference)).toBeNull();
      answerWith(new Response(null, { status: 500 }));
      await expect(transport.loadPhoto(reference)).rejects.toMatchObject({
        kind: "unreachable",
      });
    });
  });
});
