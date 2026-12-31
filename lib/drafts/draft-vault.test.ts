import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDraftContent, DRAFT_FORMAT } from "@/lib/drafts/draft-content";
import { createDraftTransport } from "@/lib/drafts/draft-transport";
import {
  createCodeStorage,
  createWireServer,
} from "@/lib/drafts/draft-wire-test-helper";
import { SealingDraftVault } from "@/lib/drafts/draft-vault";

const content = createDraftContent({
  rawNote: "@Mary solved fractions #math",
  capturedAt: new Date(2026, 11, 26, 9).getTime(),
  rosterStudentId: "student_mary",
  photoId: null,
});

let server: ReturnType<typeof createWireServer>;

beforeEach(() => {
  server = createWireServer();
  vi.stubGlobal("fetch", server.fetch);
});

afterEach(() => vi.unstubAllGlobals());

function openBrowser(storage = createCodeStorage()) {
  return new SealingDraftVault(
    "workspace_1",
    createDraftTransport("workspace_1"),
    storage.device
  );
}

function save(vault: SealingDraftVault, id = "draft_1", revision = 0) {
  return vault.save({ id, revision, writeId: crypto.randomUUID(), ageMs: 0, content });
}

/** A phone that has saved one draft. */
async function phoneWithDraft() {
  const storage = createCodeStorage();
  const phone = openBrowser(storage);
  await phone.list();
  expect(await save(phone)).toMatchObject({ status: "saved", revision: 1 });
  return { phone, storage, code: phone.held!.code };
}

describe("the first device", () => {
  it("makes a code only when it has something to save", async () => {
    const phone = openBrowser();
    expect(phone.connection).toBe("unknown");
    await phone.list();
    expect(phone.connection).toBe("unset");
    expect(server.state.keyId).toBeNull();

    await save(phone);
    expect(phone.connection).toBe("connected");
    expect(server.state.keyId).toBe(phone.held?.key.id);
  });

  it("knows a new code was never shown, even once its reminder is dismissed", async () => {
    const { phone, storage, code } = await phoneWithDraft();
    expect(phone.held?.isNew).toBe(true);
    const reloaded = openBrowser(storage);
    await reloaded.loadCode();
    expect(reloaded.held).toMatchObject({ code, isNew: true });

    reloaded.dismissCodeReminder();
    const dismissed = openBrowser(storage);
    await dismissed.loadCode();
    expect(dismissed.held).toMatchObject({
      code,
      isNew: true,
      isReminderDismissed: true,
    });

    dismissed.markCodeShown();
    // A tab that has not heard about it cannot take it back.
    reloaded.dismissCodeReminder();
    const shown = openBrowser(storage);
    await shown.loadCode();
    expect(shown.held).toMatchObject({ code, isNew: false });

    // A code that was typed in is one the teacher already keeps elsewhere.
    const laptop = openBrowser();
    await laptop.list();
    await laptop.connect(code);
    expect(laptop.held?.isNew).toBeFalsy();
  });

  it("uses one code for captures saved at the same moment, in any tab", async () => {
    const storage = createCodeStorage();
    const [tab, otherTab] = [openBrowser(storage), openBrowser(storage)];
    await Promise.all([tab.list(), otherTab.list()]);
    const results = await Promise.all([
      save(tab, "draft_1"),
      save(tab, "draft_2"),
      save(otherTab, "draft_3"),
    ]);
    expect(results.map(({ status }) => status)).toEqual(["saved", "saved", "saved"]);
    expect((await openBrowser(storage).list()).drafts).toHaveLength(3);
  });

  it("does not lock drafts with a code it cannot keep", async () => {
    const storage = createCodeStorage();
    storage.settings.works = false;
    const phone = openBrowser(storage);
    await phone.list();
    expect(await save(phone)).toMatchObject({ status: "rejected" });
    expect(server.state.keyId).toBeNull();
    expect(server.rows.size).toBe(0);
  });

  it("can save before the list arrives once it has a code", async () => {
    const { storage } = await phoneWithDraft();
    const reopened = openBrowser(storage);
    await reopened.loadCode();
    expect(reopened.connection).toBe("connected");
    expect(await save(reopened, "draft_2")).toMatchObject({ status: "saved" });
  });
});

describe("another device", () => {
  it("opens the drafts after the code is typed once", async () => {
    const { code } = await phoneWithDraft();
    const storage = createCodeStorage();
    const laptop = openBrowser(storage);
    expect(await laptop.list()).toMatchObject({ drafts: [], locked: 1 });
    expect(laptop.connection).toBe("needed");
    expect(await save(laptop, "draft_2")).toEqual({ status: "needs_code" });

    expect(await laptop.connect("7K3M")).toBe("incomplete");
    expect(await laptop.connect("0000-0000-0000-0000")).toBe("wrong");
    expect(laptop.held).toBeNull();
    expect(await laptop.connect(code.toLowerCase())).toBe("connected");

    const reopened = openBrowser(storage);
    const { drafts, locked } = await reopened.list();
    expect(drafts).toMatchObject([{ id: "draft_1", content }]);
    expect(locked).toBe(0);
  });

  it("is connected by any of its tabs", async () => {
    const { code } = await phoneWithDraft();
    const storage = createCodeStorage();
    const [tab, otherTab] = [openBrowser(storage), openBrowser(storage)];
    await Promise.all([tab.list(), otherTab.list()]);
    await tab.connect(code);
    expect((await otherTab.list()).drafts).toHaveLength(1);
  });

  it("receives the current version when its own is out of date", async () => {
    const { phone, code } = await phoneWithDraft();
    const laptop = openBrowser();
    await laptop.list();
    await laptop.connect(code);
    await save(phone, "draft_1", 1);
    expect(await save(laptop, "draft_1", 1)).toMatchObject({
      status: "changed",
      draft: { revision: 2, content },
    });
    expect(await laptop.discard({ id: "draft_1", revision: 1 })).toMatchObject({
      status: "changed",
      draft: { content },
    });
  });
});

describe("a draft saved by a newer release", () => {
  it("is counted and left alone, without holding up other drafts", async () => {
    const { phone } = await phoneWithDraft();
    const newer = { ...content, format: DRAFT_FORMAT + 1, setting: "small group" };
    await phone.save({
      id: "draft_1",
      revision: 1,
      writeId: "write_newer",
      ageMs: 0,
      content: newer,
    });
    expect(await phone.list()).toMatchObject({ drafts: [], locked: 1 });

    const kept = server.rows.get("draft_1")!.content;
    // "unreachable" would make every draft on this page wait longer to be sent.
    await expect(save(phone, "draft_1", 1)).rejects.toMatchObject({
      kind: "refused",
    });
    expect(server.rows.get("draft_1")!.content).toBe(kept);
    expect(await save(phone, "draft_2")).toMatchObject({ status: "saved" });
  });
});

describe("photos", () => {
  it("open on another connected device and nowhere else", async () => {
    const phone = openBrowser();
    await phone.list();
    await phone.save({
      id: "draft_1",
      revision: 0,
      writeId: "write_1",
      ageMs: 0,
      content: { ...content, photoId: "photo_1" },
    });
    const reference = { draftId: "draft_1", photoId: "photo_1" };
    const blob = new Blob(["a photo of Mary’s work"], { type: "image/jpeg" });
    const photo = {
      blob,
      contentType: "image/jpeg" as const,
      byteSize: blob.size,
      width: 4,
      height: 3,
    };
    expect(await phone.savePhoto(reference, photo)).toEqual({ status: "saved" });
    expect((await phone.list()).photoIds).toEqual(["photo_1"]);

    const stored = Buffer.from(server.rows.get("draft_1")!.photo!).toString("latin1");
    expect(stored).not.toContain("image/jpeg");
    expect(stored).not.toContain("a photo of");

    const laptop = openBrowser();
    await laptop.list();
    await expect(laptop.loadPhoto(reference)).rejects.toThrow("not connected");
    await laptop.connect(phone.held!.code);
    const opened = await laptop.loadPhoto(reference);
    expect(opened).toMatchObject({ contentType: "image/jpeg", width: 4, height: 3 });
    expect(await opened!.blob.text()).toBe("a photo of Mary’s work");
    expect(
      await laptop.loadPhoto({ draftId: "draft_1", photoId: "photo_2" })
    ).toBeNull();
  });
});

describe("losing the code", () => {
  it("starts over with a new code and erases what the old one protected", async () => {
    const { phone } = await phoneWithDraft();
    const oldKeyId = server.state.keyId;
    const laptop = openBrowser();
    await laptop.list();
    expect(await laptop.startOver({ deleteDrafts: true })).toBe("started");

    expect(server.state.keyId).toBe(laptop.held?.key.id);
    expect(server.state.keyId).not.toBe(oldKeyId);
    expect(server.rows.get("draft_1")).toMatchObject({
      endedAs: "discarded",
      content: "",
    });
    // The old phone is told, and has nothing it could mislead itself with.
    expect(await save(phone, "draft_2")).toEqual({ status: "needs_code" });
    expect(phone.connection).toBe("needed");
  });

  it("makes a new code without deleting anything when no draft needs the old one", async () => {
    const { phone } = await phoneWithDraft();
    await phone.discard({ id: "draft_1", revision: 1 });
    const laptop = openBrowser();
    expect((await laptop.list()).locked).toBe(0);
    expect(await laptop.startOver({ deleteDrafts: false })).toBe("started");
    expect(server.state.keyId).toBe(laptop.held?.key.id);
    expect(await save(laptop, "draft_2")).toMatchObject({ status: "saved" });
  });

  it("leaves a draft that arrived meanwhile, and the code that opens it", async () => {
    const { phone } = await phoneWithDraft();
    await phone.discard({ id: "draft_1", revision: 1 });
    const laptop = openBrowser();
    expect((await laptop.list()).locked).toBe(0);
    await save(phone, "draft_2");

    expect(await laptop.startOver({ deleteDrafts: false })).toBe("drafts_waiting");
    expect(laptop.connection).toBe("needed");
    expect(server.state.keyId).toBe(phone.held?.key.id);
    expect(server.rows.get("draft_2")?.endedAs).toBeNull();
  });

  it("changes nothing when this browser cannot keep a new code", async () => {
    await phoneWithDraft();
    const keyId = server.state.keyId;
    const storage = createCodeStorage();
    storage.settings.works = false;
    const laptop = openBrowser(storage);
    await laptop.list();
    expect(await laptop.startOver({ deleteDrafts: true })).toBe("no_room");
    expect(server.state.keyId).toBe(keyId);
    expect(server.rows.get("draft_1")?.endedAs).toBeNull();
  });
});

describe("a server that is wrong or dishonest", () => {
  it("cannot get a code out of a device by naming another key", async () => {
    const { phone, code } = await phoneWithDraft();
    server.state.keyId = "f".repeat(32);
    await phone.list();
    expect(phone.connection).toBe("needed");
    expect(await phone.connect(code)).toBe("wrong");
    expect(await save(phone, "draft_2")).toEqual({ status: "needs_code" });

    const sent = await Promise.all(server.requests.map((request) => request.text()));
    expect(sent.join()).not.toContain(code);
  });

  it("is not believed when it swaps one draft for another", async () => {
    const { phone } = await phoneWithDraft();
    await save(phone, "draft_2");
    server.rows.get("draft_2")!.content = server.rows.get("draft_1")!.content;
    expect(await phone.list()).toMatchObject({
      drafts: [{ id: "draft_1" }],
      locked: 1,
    });
  });
});
