import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearDeviceDrafts,
  createDeviceDraftStore,
  type UnsyncedDraft,
} from "@/lib/drafts/device-draft-store";
import { installBrowserStorage } from "@/lib/drafts/browser-storage-test-helper";
import { createDraftContent, DRAFT_FORMAT } from "@/lib/drafts/draft-content";
import { deriveDraftKey } from "@/lib/drafts/draft-code";
import { DraftStore } from "@/lib/drafts/draft-store";
import { createDraftServer } from "@/lib/drafts/draft-sync-test-helper";
import type { PhotoDraft } from "@/lib/evidence/normalize-evidence-photo";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

const CAPTURED_AT = Date.UTC(2026, 11, 26, 15);
const EXPIRES_AT = CAPTURED_AT + 7 * 24 * 60 * 60_000;

function draft(id: string, rawNote = "@Mary solved it"): UnsyncedDraft {
  const content = createDraftContent({
    rawNote,
    capturedAt: CAPTURED_AT,
    rosterStudentId: "student_mary",
    photoId: null,
  });
  return {
    id,
    capturedAt: CAPTURED_AT,
    expiresAt: EXPIRES_AT,
    content,
    base: { revision: 0, writeId: "", content },
    writeIds: ["write_1"],
    discarding: false,
  };
}

function photo(
  bytes = [1, 2, 3],
  contentType: PhotoDraft["contentType"] = "image/webp"
): PhotoDraft {
  return {
    blob: new Blob([new Uint8Array(bytes)], { type: contentType }),
    contentType,
    byteSize: bytes.length,
    width: 320,
    height: 240,
  };
}

/** A photo that cannot be stored until `release` is called, as a large one is slow to seal. */
function slowPhoto() {
  const slow = photo();
  const bytes = slow.blob.arrayBuffer();
  let release = () => undefined as void;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  slow.blob.arrayBuffer = () => released.then(() => bytes);
  return { slow, release };
}

const PHOTO = { draftId: "draft_1", photoId: "photo_1", expiresAt: EXPIRES_AT };

describe("device draft store", () => {
  let browser: ReturnType<typeof installBrowserStorage>;

  beforeEach(() => {
    vi.spyOn(Date, "now").mockReturnValue(CAPTURED_AT + 1_000);
    browser = installBrowserStorage();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("hands a closed page's work to the next page, and only once", async () => {
    const closed = createDeviceDraftStore("workspace_1");
    await closed.claim();
    expect(await closed.put(draft("draft_1"))).toBe(true);

    const beside = createDeviceDraftStore("workspace_1");
    expect(await beside.claim()).toEqual([]);

    browser.closePages();
    const next = createDeviceDraftStore("workspace_1");
    expect(await next.claim()).toEqual([draft("draft_1")]);
    expect(await next.claim()).toEqual([]);
    expect(browser.rows("unsynced")).toHaveLength(1);
  });

  it("hands over an unsaved edit, and drops one it cannot read but not its draft", async () => {
    const closed = createDeviceDraftStore("workspace_1");
    await closed.claim();
    const saved = draft("draft_1");
    const edit = {
      base: saved.content,
      content: { ...saved.content, evidenceNote: "Half a sentence" },
    };
    const broken = { base: saved.content, content: { ...saved.content, photoId: 7 } };
    await closed.put({ ...saved, edit });
    await closed.put({
      ...draft("draft_2"),
      edit: broken as unknown as typeof edit,
    });

    browser.closePages();
    const claimed = await createDeviceDraftStore("workspace_1").claim();
    expect(claimed.find(({ id }) => id === "draft_1")).toEqual({ ...saved, edit });
    expect(claimed.find(({ id }) => id === "draft_2")).toEqual(draft("draft_2"));
  });

  it("never stores a note or its handle in readable form", async () => {
    const store = createDeviceDraftStore("workspace_1");
    await store.put(draft("draft_1", "@Mary cried during fractions"));

    const [stored] = browser.rows("unsynced");
    const bytes = new TextDecoder("latin1").decode(
      stored.ciphertext as ArrayBuffer
    );
    expect(Object.keys(stored).sort()).toEqual([
      "ciphertext",
      "draftId",
      "expiresAt",
      "iv",
      "key",
      "pageId",
      "updatedAt",
      "workspaceId",
    ]);
    expect(bytes + JSON.stringify(stored)).not.toMatch(/mary|cried|fractions/i);
    const [{ cryptoKey }] = browser.rows("keys");
    expect((cryptoKey as CryptoKey).extractable).toBe(false);
  });

  it("keeps each workspace's work to itself", async () => {
    const first = createDeviceDraftStore("workspace_1");
    await first.put(draft("draft_1"));
    await first.savePhoto(PHOTO, photo());
    browser.closePages();

    const other = createDeviceDraftStore("workspace_2");
    expect(await other.claim()).toEqual([]);
    expect(await other.loadPhoto("draft_1", "photo_1")).toBeNull();
    expect(browser.rows("unsynced")).toHaveLength(1);
  });

  it("keeps an unreadable recovery record for another attempt", async () => {
    await createDeviceDraftStore("workspace_1").put(draft("draft_1"));
    browser.closePages();
    const [row] = browser.rows("unsynced");
    const bytes = new Uint8Array(row.ciphertext as ArrayBuffer);
    bytes[0] ^= 1;
    const next = createDeviceDraftStore("workspace_1");
    expect(await next.claim()).toEqual([]);
    expect(next.recoveryIncomplete).toBe(true);
    expect(browser.rows("unsynced")).toHaveLength(1);
    bytes[0] ^= 1;
    expect(await next.claim()).toEqual([draft("draft_1")]);
    expect(next.recoveryIncomplete).toBe(false);
  });

  it("keeps a newer release's work for the page that can read it", async () => {
    const newer = { ...draft("draft_1"), format: DRAFT_FORMAT + 1 };
    await createDeviceDraftStore("workspace_1").put(newer);
    browser.closePages();
    const next = createDeviceDraftStore("workspace_1");
    expect(await next.claim()).toEqual([]);
    expect(next.recoveryIncomplete).toBe(true);
    expect(browser.rows("unsynced")).toHaveLength(1);
  });

  it("removes work once the server has it", async () => {
    const store = createDeviceDraftStore("workspace_1");
    await store.put(draft("draft_1"));
    expect(await store.remove("draft_1")).toBe(true);
    expect(browser.rows("unsynced")).toEqual([]);
  });

  it("keeps only the newest of several quick changes", async () => {
    const store = createDeviceDraftStore("workspace_1");
    await Promise.all([
      store.put(draft("draft_1", "@Mary a")),
      store.put(draft("draft_1", "@Mary ab")),
      store.put(draft("draft_1", "@Mary abc")),
    ]);
    browser.closePages();

    const [claimed] = await createDeviceDraftStore("workspace_1").claim();
    expect(claimed.content.rawNote).toBe("@Mary abc");
  });

  it("says so when the browser will not store work", async () => {
    browser.refuseWrites();
    const store = createDeviceDraftStore("workspace_1");
    expect(await store.put(draft("draft_1"))).toBe(false);
    expect(await store.savePhoto(PHOTO, photo())).toBe(false);
  });

  it("restores a photo on this device until its draft ends", async () => {
    const store = createDeviceDraftStore("workspace_1");
    expect(await store.savePhoto(PHOTO, photo([1, 2, 3], "image/jpeg"))).toBe(
      true
    );

    const restored = await store.loadPhoto("draft_1", "photo_1");
    expect(restored).toMatchObject({
      blob: { type: "image/jpeg" },
      contentType: "image/jpeg",
      byteSize: 3,
      width: 320,
      height: 240,
    });
    expect(new Uint8Array(await restored!.blob.arrayBuffer())).toEqual(
      new Uint8Array([1, 2, 3])
    );
    expect(await store.loadPhoto("draft_1", "photo_2")).toBeNull();

    await store.sweep(["draft_2"]);
    expect(browser.rows("draft-photos")).toHaveLength(1);
    await store.sweep(["draft_1"]);
    expect(browser.rows("draft-photos")).toEqual([]);
  });

  it("removes a photo even when it was still being stored", async () => {
    const store = createDeviceDraftStore("workspace_1");
    const { slow, release } = slowPhoto();
    const saved = store.savePhoto(PHOTO, slow);
    const removed = store.removePhoto(PHOTO.draftId, PHOTO.photoId);
    await new Promise((resolve) => setTimeout(resolve, 50));
    release();
    await Promise.all([saved, removed]);
    expect(browser.rows("draft-photos")).toEqual([]);
  });

  it("still removes finished work when another draft could not be stored", async () => {
    const store = createDeviceDraftStore("workspace_1");
    await store.put(draft("approved"));
    browser.refuseWrites();
    const [kept] = await Promise.all([
      store.put(draft("next")),
      store.remove("approved"),
    ]);
    expect(kept).toBe(false);
    expect(browser.rows("unsynced")).toEqual([]);
  });

  it("holds an approved capture until the save, and nothing after it", async () => {
    const { openVault, approve } = createDraftServer().connect();
    const store = new DraftStore(openVault, () =>
      createDeviceDraftStore("workspace_1")
    );
    await store.start();
    const { slow, release } = slowPhoto();
    const stored = () => [
      browser.rows("unsynced").length,
      browser.rows("draft-photos").length,
    ];
    const atSubmit: number[][] = [];
    const { result } = store.approveCapture(
      { rawNote: "@Mary solved it", rosterStudentId: "student_mary", photo: slow },
      (_content, approved) => {
        atSubmit.push(stored());
        return approve(approved.sourceDraftId)(approved);
      }
    );
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(atSubmit).toEqual([]);
    release();

    await expect(result).resolves.toEqual({ success: true });
    expect(atSubmit).toEqual([[1, 1]]);
    await vi.waitFor(() => expect(stored()).toEqual([0, 0]));
    await store.close();
  });

  it("leaves shared photo bytes for another tab with pending corrections", async () => {
    const editor = createDeviceDraftStore("workspace_1");
    const other = createDeviceDraftStore("workspace_1");
    const work = draft("draft_1");
    work.content.photoId = PHOTO.photoId;
    await editor.put(work);
    await editor.savePhoto(PHOTO, photo());
    await other.removePhoto(PHOTO.draftId, PHOTO.photoId);
    await other.sweep([PHOTO.draftId]);
    expect(await editor.loadPhoto(PHOTO.draftId, PHOTO.photoId)).not.toBeNull();
    await editor.remove(PHOTO.draftId);
    await other.sweep([PHOTO.draftId]);
    expect(browser.rows("draft-photos")).toHaveLength(0);
  });

  it("limits how many photos wait on one device", async () => {
    const store = createDeviceDraftStore("workspace_1");
    await store.savePhoto(PHOTO, photo());
    const stored = browser.databases
      .get("classtrace-photo-drafts")!
      .stores.get("draft-photos")!;
    const [row] = stored.values();
    for (let index = 1; index < INPUT_LIMITS.localEvidencePhotos; index += 1) {
      stored.set(`other-${index}`, row);
    }

    expect(
      await store.savePhoto({ ...PHOTO, photoId: "photo_2" }, photo())
    ).toBe(false);
  });

  it("drops work and photos at seven days, even unsynced", async () => {
    const store = createDeviceDraftStore("workspace_1");
    await store.put(draft("draft_1"));
    await store.savePhoto(PHOTO, photo());
    browser.closePages();
    vi.mocked(Date.now).mockReturnValue(EXPIRES_AT);

    const next = createDeviceDraftStore("workspace_1");
    expect(await next.claim()).toEqual([]);
    expect(await next.loadPhoto("draft_1", "photo_1")).toBeNull();
    await next.sweep([]);
    expect(browser.rows("unsynced")).toEqual([]);
    expect(browser.rows("draft-photos")).toEqual([]);
  });

  it("stores nothing after closing, and signing out leaves nothing behind", async () => {
    const store = createDeviceDraftStore("workspace_1");
    await store.put(draft("draft_1"));
    await store.savePhoto(PHOTO, photo());
    await store.close();
    expect(await store.put(draft("draft_2"))).toBe(false);
    expect(await store.savePhoto(PHOTO, photo())).toBe(false);

    await clearDeviceDrafts();
    expect(browser.databases.size).toBe(0);
  });

  it("keeps the draft code for each workspace, and never in readable form", async () => {
    const code = "7K3M9QXT2B4HWZ0R";
    const key = await deriveDraftKey(code, "workspace_1");
    const held = { code, key, isNew: true };
    const store = createDeviceDraftStore("workspace_1");
    expect(await store.loadCode()).toBeNull();
    expect(await store.saveCode(held, { replace: false })).toEqual(held);

    const reopened = createDeviceDraftStore("workspace_1");
    expect(await reopened.loadCode()).toEqual(held);
    expect(await createDeviceDraftStore("workspace_2").loadCode()).toBeNull();

    const stored = browser.rows("keys");
    expect(JSON.stringify(stored, (_, value) =>
      ArrayBuffer.isView(value) || value instanceof ArrayBuffer
        ? Buffer.from(value as ArrayBuffer).toString("latin1")
        : value
    )).not.toContain(code);

    await store.close();
    await clearDeviceDrafts();
    expect(await createDeviceDraftStore("workspace_1").loadCode()).toBeNull();
  });

  it("notes what the teacher did about a code only while it is the one kept", async () => {
    const [first, second] = await Promise.all(
      ["7K3M9QXT2B4HWZ0R", "7K3M9QXT2B4HWZ0S"].map(async (code) => ({
        code,
        key: await deriveDraftKey(code, "workspace_1"),
        isNew: true,
      }))
    );
    const store = createDeviceDraftStore("workspace_1");
    await store.saveCode(first, { replace: false });
    await store.noteCodeProgress(first.key.id, { isReminderDismissed: true });
    expect(await store.loadCode()).toEqual({ ...first, isReminderDismissed: true });
    await store.noteCodeProgress(first.key.id, { isNew: false });
    expect(await store.loadCode()).toEqual({
      ...first,
      isNew: false,
      isReminderDismissed: true,
    });

    // Another tab made a new code since, so what is known about it stands.
    await store.saveCode(second, { replace: true });
    await store.noteCodeProgress(first.key.id, { isNew: false });
    expect(await store.loadCode()).toEqual(second);
  });

  it("lets the first tab's code win unless the teacher replaces it", async () => {
    const [first, second] = await Promise.all(
      ["7K3M9QXT2B4HWZ0R", "7K3M9QXT2B4HWZ0S"].map(async (code) => ({
        code,
        key: await deriveDraftKey(code, "workspace_1"),
      }))
    );
    const store = createDeviceDraftStore("workspace_1");
    await store.saveCode(first, { replace: false });
    expect(await store.saveCode(second, { replace: false })).toEqual(first);
    expect(await store.saveCode(second, { replace: true })).toEqual(second);
    expect(await store.loadCode()).toEqual(second);

    browser.refuseWrites();
    expect(await store.saveCode(first, { replace: true })).toBeNull();
  });

  it("replaces the photo storage of earlier versions", async () => {
    browser.databases.set("classtrace-photo-drafts", {
      version: 1,
      stores: new Map([["photos", new Map([["old", { key: "old" }]])]]),
    });

    await createDeviceDraftStore("workspace_1").put(draft("draft_1"));

    const { stores } = browser.databases.get("classtrace-photo-drafts")!;
    expect([...stores.keys()].sort()).toEqual([
      "draft-photos",
      "keys",
      "unsynced",
    ]);
  });

  it("keeps unsynced work, photos and the code when the storage is upgraded", async () => {
    const code = "7K3M9QXT2B4HWZ0R";
    const held = { code, key: await deriveDraftKey(code, "workspace_1") };
    const before = createDeviceDraftStore("workspace_1");
    await before.saveCode(held, { replace: false });
    await before.put(draft("draft_1"));
    await before.savePhoto(PHOTO, photo());
    browser.closePages();

    const { open } = indexedDB;
    vi.stubGlobal("indexedDB", {
      ...indexedDB,
      open: (name: string, version: number) => open(name, version + 1),
    });
    const after = createDeviceDraftStore("workspace_1");
    expect(await after.claim()).toEqual([draft("draft_1")]);
    expect(await after.loadPhoto("draft_1", "photo_1")).toMatchObject({
      byteSize: 3,
    });
    expect((await after.loadCode())?.code).toBe(code);
    expect(browser.databases.get("classtrace-photo-drafts")!.version).toBe(3);
  });
});
