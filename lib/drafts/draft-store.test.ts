import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DraftStore,
  NOTHING_WRITTEN,
  type ApprovedVersion,
  type DraftEvent,
} from "./draft-store";
import type { DraftContent, DraftReviewChanges } from "./draft-content";
import { DRAFT_LIFETIME_MS } from "./draft-sync";
import { createBrowserStorage, createDraftServer } from "./draft-sync-test-helper";
import { DraftTransportError } from "./draft-transport";
import type { PhotoDraft } from "@/lib/evidence/normalize-evidence-photo";

const NOW = new Date("2026-12-07T15:00:00Z");
const photo = { byteSize: 3, width: 4, height: 3 } as PhotoDraft;

async function openDevice(
  server: ReturnType<typeof createDraftServer>,
  storage = createBrowserStorage(),
  { online = true, isConnected = true } = {}
) {
  const { openVault, access, network, approve } = server.connect();
  network.online = online;
  if (!isConnected) Object.assign(access, { connection: "needed", held: null });
  const store = new DraftStore(openVault, storage.openPage);
  const events: DraftEvent[] = [];
  store.onEvent((event) => events.push(event));
  const refreshed = store.refresh();
  await vi.advanceTimersByTimeAsync(50);
  await refreshed;
  return {
    store,
    storage,
    network,
    access,
    events,
    approve,
    drafts: () => store.getSnapshot().drafts,
    draft: (id: string) => {
      const draft = store.getSnapshot().drafts.find((open) => open.id === id);
      if (!draft) throw new Error(`No open draft ${id}`);
      return draft;
    },
    refresh: async () => {
      void store.refresh();
      await settle();
    },
  };
}

type Device = Awaited<ReturnType<typeof openDevice>>;

function settle(ms = 1_000) {
  return vi.advanceTimersByTimeAsync(ms);
}

function captureOn({ store }: Device, rawNote = "@Mary solved fractions #math") {
  return store.capture({ rawNote, rosterStudentId: "student_mary" });
}

/** Changes a draft the way the review does: an edit, then Save changes. */
function saveChange(store: DraftStore, id: string, changes: DraftReviewChanges) {
  store.edit(id, changes);
  store.saveEdit(id);
}

function savePhoto(store: DraftStore, id: string, draft: PhotoDraft | null) {
  store.editPhoto(id, draft);
  store.saveEdit(id);
}

/** A phone that captured one draft, and a laptop that has loaded it. */
async function phoneAndLaptop() {
  const server = createDraftServer();
  const phone = await openDevice(server);
  const id = captureOn(phone);
  await settle();
  const laptop = await openDevice(server);
  return { server, phone, laptop, id };
}

async function approveOn({ store, draft, approve }: Device, id: string) {
  const approval = store.approve(id, draft(id).content, approve(id));
  await settle();
  return approval;
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("resuming on another device", () => {
  it("carries the capture, corrections and student to a second device", async () => {
    const { phone, laptop, id } = await phoneAndLaptop();
    expect(laptop.draft(id).content).toEqual(phone.draft(id).content);

    saveChange(phone.store, id, { corrections: { topic: "fractions" } });
    saveChange(phone.store, id, {
      evidenceNote: "Solved three fraction problems.",
      rosterStudentId: "student_jeff",
      evidenceDate: "2026-12-04",
    });
    await settle();
    await laptop.refresh();

    expect(laptop.draft(id)).toMatchObject({
      sync: "saved",
      remoteChanges: 1,
      content: {
        rawNote: "@Mary solved fractions #math",
        evidenceNote: "Solved three fraction problems.",
        rosterStudentId: "student_jeff",
        evidenceDate: "2026-12-04",
        corrections: { topic: "fractions" },
      },
    });
  });

  it("counts work as at risk until this browser or the server has it", async () => {
    const phone = await openDevice(createDraftServer());
    phone.storage.settings.writeMs = 300;
    const id = captureOn(phone);
    expect(phone.store.atRisk.storing).toBe(1);
    // The server has it, so it no longer matters that this browser does not.
    await settle(100);
    expect(phone.draft(id).sync).toBe("saved");
    expect(phone.store.atRisk.storing).toBe(0);

    phone.store.editPhoto(id, photo);
    expect(phone.store.atRisk.storing).toBe(1);
    await settle();
    expect(phone.draft(id).edit).not.toBeNull();
    expect(phone.store.atRisk.storing).toBe(0);
  });

  it("saves a capture at once, and an edit once, when the teacher says so", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    const id = captureOn(phone);
    expect(phone.draft(id).sync).toBe("saving");
    await settle(30);
    expect(phone.draft(id).sync).toBe("saved");

    for (const evidenceNote of ["S", "So", "Sol", "Solved"]) {
      phone.store.edit(id, { evidenceNote });
      await settle(5_000);
    }
    expect(server.saves).toHaveBeenCalledTimes(1);
    phone.store.saveEdit(id);
    await settle();
    expect(server.saves).toHaveBeenCalledTimes(2);
  });

});

describe("capturing several students at once", () => {
  const group = (size: number, withPhoto: number[] = []) =>
    Array.from({ length: size }, (_, index) => ({
      rawNote: `@s${index} note ${index}`,
      rosterStudentId: `student_${index}`,
      photo: withPhoto.includes(index) ? photo : undefined,
    }));

  it("makes drafts that know nothing of each other", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    const ids = phone.store.captureAll(group(3, [0, 2]));
    await settle();

    expect(new Set(ids).size).toBe(3);
    const contents = phone.drafts().map(({ content }) => content);
    expect(contents.map(({ rawNote }) => rawNote)).toEqual([
      "@s0 note 0",
      "@s1 note 1",
      "@s2 note 2",
    ]);
    expect(contents.map(({ versionOf }) => versionOf)).toEqual([null, null, null]);
    // Each photo has an ID and a key of its own, so one can go without the other.
    const [first, second, third] = contents.map(({ photoId }) => photoId);
    expect(second).toBeNull();
    expect(new Set([first, second, third]).size).toBe(3);
    expect(server.photos.size).toBe(2);
    contents.forEach((content, index) => {
      const own = JSON.stringify(content);
      ids.forEach((id) => expect(own).not.toContain(id));
      [0, 1, 2]
        .filter((other) => other !== index)
        .forEach((other) => expect(own).not.toContain(`note ${other}`));
    });
  });

  it("lists them in the order named on every device", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    const ids = phone.store.captureAll(group(10));
    expect(phone.drafts().map(({ id }) => id)).toEqual(ids);
    await settle();
    // They were all captured on the same day, even at midnight.
    expect(new Set(phone.drafts().map(({ content }) => content.capturedOn)).size).toBe(1);
    const laptop = await openDevice(server);
    expect(laptop.drafts().map(({ id }) => id)).toEqual(ids);
  });

  it("lets each be approved, changed or deleted without touching the rest", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    const [approved, changed, deleted, left] = phone.store.captureAll(
      group(4, [0, 1, 3])
    );
    await settle();

    const submit = vi.fn(phone.approve(approved));
    const approval = phone.store.approve(
      approved,
      phone.draft(approved).content,
      submit
    );
    await settle();
    expect(await approval).toEqual({ success: true });
    expect(submit).toHaveBeenCalledExactlyOnceWith({
      sourceDraftId: approved,
      versionId: undefined,
      draftRevision: 1,
      photo,
    });
    saveChange(phone.store, changed, { evidenceNote: "Reworded." });
    phone.store.discard(deleted);
    await settle();

    const laptop = await openDevice(server);
    await settle();
    expect(laptop.drafts().map(({ id }) => id).sort()).toEqual([changed, left].sort());
    expect(laptop.draft(changed)).toMatchObject({
      photo,
      content: { evidenceNote: "Reworded." },
    });
    expect(laptop.draft(left)).toMatchObject({
      photo,
      content: { evidenceNote: "note 3" },
    });
  });

  it("sends a few at a time until all are saved, then their photos", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    const { vault } = server.connect();
    let sending = 0;
    let mostAtOnce = 0;
    const order: string[] = [];
    async function track<Result>(kind: string, run: () => Promise<Result>) {
      sending += 1;
      mostAtOnce = Math.max(mostAtOnce, sending);
      const result = await run();
      sending -= 1;
      order.push(kind);
      return result;
    }
    const store = new DraftStore(
      () =>
        Object.assign(Object.create(vault), {
          save: (...args: Parameters<typeof vault.save>) =>
            track("text", () => vault.save(...args)),
          savePhoto: (...args: Parameters<typeof vault.savePhoto>) =>
            track("photo", () => vault.savePhoto(...args)),
        }),
      phone.storage.openPage
    );
    void store.start();
    await settle();
    store.captureAll(group(10, [0, 1, 2]));
    await settle(20);
    expect(server.saves).toHaveBeenCalledTimes(4);
    await settle(400);

    expect(mostAtOnce).toBe(4);
    expect(order).toEqual([...Array(10).fill("text"), ...Array(3).fill("photo")]);
    expect(store.getSnapshot().drafts.every(({ sync }) => sync === "saved")).toBe(true);
  });

  it("sends all of them when the page may be closing", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    phone.store.captureAll(group(10));
    phone.store.saveBeforeHiding();
    await settle(20);
    expect(server.saves).toHaveBeenCalledTimes(10);
  });

  it("sends all of them, and their photos, before signing out", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    phone.store.captureAll(group(10, [4, 5]));
    const flushed = phone.store.flush(6_000);
    await settle(500);
    await flushed;
    expect(server.rows.size).toBe(10);
    expect(server.photos.size).toBe(2);
    expect(phone.store.atRisk).toMatchObject({ drafts: 0, photos: 0 });
  });

  it("tries every draft before signing out, even when one fails", async () => {
    const server = createDraftServer();
    const { vault } = server.connect();
    const store = new DraftStore(
      () =>
        Object.assign(Object.create(vault), {
          save: (...args: Parameters<typeof vault.save>) =>
            args[0].content.rawNote.endsWith("note 1")
              ? Promise.reject(new DraftTransportError("unreachable"))
              : vault.save(...args),
        }),
      createBrowserStorage().openPage
    );
    void store.start();
    await settle();
    store.captureAll(group(10));
    const flushed = store.flush(6_000);
    await settle(100);
    await flushed;
    expect(store.atRisk.drafts).toBe(1);
  });

  it("keeps all of them here without a connection, and says so of each", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    phone.network.online = false;
    const ids = phone.store.captureAll(group(10, [9]));
    await settle();
    expect(phone.drafts().map(({ sync }) => sync)).toEqual(Array(10).fill("waiting"));
    expect(phone.storage.unsynced.size).toBe(10);

    const reopened = await openDevice(server, phone.storage);
    await settle();
    expect(reopened.drafts().map(({ id }) => id)).toEqual(ids);
    expect(reopened.drafts().map(({ sync }) => sync)).toEqual(Array(10).fill("saved"));
    expect(server.rows.size).toBe(10);
    expect(server.photos.size).toBe(1);
  });

  it("tries again as soon for ten as for one", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    phone.network.online = false;
    phone.store.captureAll(group(10));
    await settle(500);
    phone.network.online = true;
    // The first retry is two seconds after the first failure.
    await settle(2_000);
    expect(phone.drafts().map(({ sync }) => sync)).toEqual(Array(10).fill("saved"));
  });

  it("gives every draft a turn while some keep failing", async () => {
    const server = createDraftServer();
    const { vault } = server.connect();
    const store = new DraftStore(
      () =>
        Object.assign(Object.create(vault), {
          save: (...args: Parameters<typeof vault.save>) =>
            /note [0-4]$/.test(args[0].content.rawNote)
              ? Promise.reject(new DraftTransportError("unreachable"))
              : vault.save(...args),
        }),
      createBrowserStorage().openPage
    );
    void store.start();
    await settle();
    store.captureAll(group(8, [6]));
    await settle(60_000);
    expect(store.getSnapshot().drafts.map(({ sync }) => sync)).toEqual([
      ...Array(5).fill("waiting"),
      ...Array(3).fill("saved"),
    ]);
    // Text that keeps failing does not hold up a photo either.
    expect(server.photos.size).toBe(1);
  });
});

describe("changing a draft on two devices at once", () => {
  async function changedOnBoth() {
    const devices = await phoneAndLaptop();
    const { phone, laptop, id } = devices;
    saveChange(phone.store, id, { evidenceNote: "Written on the phone." });
    await settle();
    saveChange(laptop.store, id, { corrections: { topic: "fractions" } });
    await settle();
    return devices;
  }

  it("splits on explicit save if the reviewed version changed during editing", async () => {
    const { phone, laptop, id } = await phoneAndLaptop();
    laptop.store.edit(id, { evidenceNote: "Laptop edit." });
    saveChange(phone.store, id, { evidenceNote: "Phone edit." });
    await settle();
    await laptop.refresh();
    expect(laptop.draft(id).edit).toMatchObject({ changedElsewhere: true });
    laptop.store.saveEdit(id);
    await settle();
    expect(laptop.draft(id).content.evidenceNote).toBe("Phone edit.");
    expect(laptop.drafts().find((draft) => draft.id !== id)?.content).toMatchObject({
      versionOf: id,
      evidenceNote: "Laptop edit.",
    });
  });

  it("keeps both versions, and every device sees the same two", async () => {
    const { phone, laptop, id } = await changedOnBoth();
    await phone.refresh();
    for (const device of [phone, laptop]) {
      expect(device.drafts()).toHaveLength(2);
      expect(device.draft(id)).toMatchObject({
        sync: "saved",
        content: {
          evidenceNote: "Written on the phone.",
          corrections: {},
          versionOf: null,
        },
      });
      const copy = device.drafts().find((draft) => draft.id !== id)!;
      // As old as the original, so keeping a version never extends its week.
      expect(copy.expiresAt - device.draft(id).expiresAt).toBeLessThan(1_000);
      expect(copy).toMatchObject({
        sync: "saved",
        content: {
          evidenceNote: "solved fractions #math",
          corrections: { topic: "fractions" },
          versionOf: id,
        },
      });
    }
    const copyId = laptop.drafts().find((draft) => draft.id !== id)!.id;
    expect(laptop.events).toEqual([{ type: "split", id, copyId }]);
  });

  it("keeps the photo with both versions", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    const id = phone.store.capture({
      rawNote: "@Mary drew a model",
      rosterStudentId: "student_mary",
      photo,
    });
    await settle();
    const laptop = await openDevice(server);
    saveChange(laptop.store, id, { evidenceNote: "Written on the laptop." });
    await settle();
    saveChange(phone.store, id, { evidenceNote: "Written on the phone." });
    await settle();

    expect(phone.drafts().map((draft) => draft.photo)).toEqual([photo, photo]);
    const [first, second] = phone.drafts();
    expect(first.content.photoId).not.toBe(second.content.photoId);
  });

  it("does not split when both devices made the same change", async () => {
    const { phone, laptop, id } = await phoneAndLaptop();
    saveChange(phone.store, id, { evidenceNote: "The same words." });
    await settle();
    saveChange(laptop.store, id, { evidenceNote: "The same words." });
    await settle();
    expect(laptop.drafts()).toMatchObject([{ id, sync: "saved" }]);
    expect(laptop.events).toEqual([]);
  });

  it("keeps work a closed page left on an older version", async () => {
    const { server, phone, laptop, id } = await phoneAndLaptop();
    laptop.network.online = false;
    saveChange(laptop.store, id, { evidenceNote: "Written on the laptop." });
    await settle();
    saveChange(phone.store, id, { evidenceNote: "Written on the phone." });
    await settle();

    const reopened = await openDevice(server, laptop.storage);
    await settle();
    expect(
      reopened.drafts().map(({ content }) => content.evidenceNote).sort()
    ).toEqual(["Written on the laptop.", "Written on the phone."]);
  });
});

describe("an unsaved edit", () => {
  const EDITED = "Half a sentence about";
  const edited = (device: Device, id: string) => {
    device.store.edit(id, { evidenceNote: EDITED });
    return device;
  };

  it("stays on this device, beside the draft other devices see", async () => {
    const { server, phone, laptop, id } = await phoneAndLaptop();
    const saved = laptop.draft(id).content;
    edited(laptop, id);
    laptop.store.saveBeforeHiding();
    await laptop.refresh();
    await settle(60_000);

    expect(laptop.draft(id)).toMatchObject({
      sync: "saved",
      content: saved,
      edit: { content: { evidenceNote: EDITED }, changedElsewhere: false },
    });
    expect(server.saves).toHaveBeenCalledTimes(1);
    await phone.refresh();
    expect(phone.draft(id)).toMatchObject({ content: saved, edit: null });
    expect(laptop.store.atRisk.drafts).toBe(1);
  });

  it("comes back after a reload, until it is saved or cancelled", async () => {
    const { server, laptop, id } = await phoneAndLaptop();
    edited(laptop, id);
    let page = await openDevice(server, laptop.storage);
    expect(page.draft(id).edit?.content.evidenceNote).toBe(EDITED);

    page.store.cancelEdit(id);
    await settle();
    expect(page.draft(id)).toMatchObject({ edit: null, sync: "saved" });
    page = await openDevice(server, laptop.storage);
    expect(page.draft(id).edit).toBeNull();
    expect(laptop.storage.unsynced.size).toBe(0);

    edited(page, id).store.saveEdit(id);
    await settle();
    expect(page.draft(id)).toMatchObject({
      sync: "saved",
      edit: null,
      content: { evidenceNote: EDITED },
    });
    expect(laptop.storage.unsynced.size).toBe(0);
  });

  it("is nothing once the teacher changes everything back", async () => {
    const { laptop, id } = await phoneAndLaptop();
    const { evidenceNote } = laptop.draft(id).content;
    edited(laptop, id).store.edit(id, { evidenceNote });
    expect(laptop.draft(id).edit).toBeNull();
    await settle();
    expect(laptop.storage.unsynced.size).toBe(0);
  });

  it.each(["approved", "discarded"] as const)(
    "is left with the teacher when another device has %s the draft",
    async (ending) => {
      const { phone, laptop, id } = await phoneAndLaptop();
      edited(laptop, id);
      if (ending === "approved") await approveOn(phone, id);
      else phone.store.discard(id);
      await settle();
      await laptop.refresh();
      expect(laptop.draft(id)).toMatchObject({
        endedAs: ending,
        edit: { content: { evidenceNote: EDITED } },
      });
      // Saving cannot reach a draft that has ended, and must not lose the text.
      laptop.store.saveEdit(id);
      expect(laptop.draft(id).edit).not.toBeNull();

      const copyId = laptop.store.keepAsNew(id)!;
      await settle();
      await phone.refresh();
      expect(phone.draft(copyId)).toMatchObject({
        edit: null,
        content: { evidenceNote: EDITED, versionOf: null },
      });
    }
  );

  it("survives a remote change, and saving it then keeps both", async () => {
    const { phone, laptop, id } = await phoneAndLaptop();
    edited(laptop, id);
    saveChange(phone.store, id, { corrections: { topic: "fractions" } });
    await settle();
    await laptop.refresh();
    expect(laptop.draft(id)).toMatchObject({
      content: { corrections: { topic: "fractions" } },
      edit: { content: { evidenceNote: EDITED }, changedElsewhere: true },
    });

    laptop.store.saveEdit(id);
    await settle();
    await phone.refresh();
    expect(phone.drafts()).toHaveLength(2);
    expect(phone.draft(id).content.corrections).toEqual({ topic: "fractions" });
    const copy = phone.drafts().find((draft) => draft.id !== id)!;
    expect(copy.content).toMatchObject({ evidenceNote: EDITED, versionOf: id });
  });

  it("continues on the teacher's own version when a draft splits", async () => {
    const { phone, laptop, id } = await phoneAndLaptop();
    laptop.network.online = false;
    saveChange(laptop.store, id, { evidenceNote: "Saved offline." });
    edited(laptop, id);
    saveChange(phone.store, id, { evidenceNote: "Saved on the phone." });
    await settle();
    laptop.network.online = true;
    await laptop.refresh();

    expect(laptop.draft(id)).toMatchObject({
      edit: null,
      content: { evidenceNote: "Saved on the phone." },
    });
    const copy = laptop.drafts().find((draft) => draft.id !== id)!;
    expect(copy).toMatchObject({
      content: { evidenceNote: "Saved offline." },
      edit: { content: { evidenceNote: EDITED }, changedElsewhere: false },
    });
  });

  it("keeps the edits of two pages that were both changing one draft", async () => {
    const { server, laptop, id } = await phoneAndLaptop();
    edited(laptop, id);
    const { edit } = laptop.storage.unsynced.get(id) ?? {};
    await settle();
    const left = structuredClone(laptop.storage.unsynced.get(id)!);
    expect(edit ?? left.edit).toBeTruthy();

    // Another page has its own edit when it picks up the closed page's work.
    const other = await openDevice(server);
    other.store.edit(id, { evidenceNote: "The other tab's words." });
    const claimed = [left];
    const page = other.storage.openPage();
    const device = { ...page, claim: async () => claimed.splice(0) };
    const store = new DraftStore(server.connect().openVault, () => device);
    void store.refresh();
    await settle();
    store.edit(id, { evidenceNote: "The other tab's words." });
    claimed.push(structuredClone(left));
    left.edit!.content.evidenceNote = "Different words.";
    claimed.push(left);
    void store.refresh();
    await settle();
    const texts = store
      .getSnapshot()
      .drafts.map((draft) => draft.edit?.content.evidenceNote)
      .sort();
    expect(texts).toContain("The other tab's words.");
    expect(texts).toContain("Different words.");
    await store.close();
  });

  it("holds a photo choice the same way", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    const id = phone.store.capture({
      rawNote: "@Mary drew a model",
      rosterStudentId: "student_mary",
      photo,
    });
    await settle();
    const retake = { ...photo, width: 9 };
    phone.store.editPhoto(id, retake);
    await settle();
    expect(phone.draft(id)).toMatchObject({ photo, edit: { photo: retake } });
    expect(server.savedPhotos).toHaveBeenCalledOnce();

    const reopened = await openDevice(server, phone.storage);
    await settle();
    expect(reopened.draft(id)).toMatchObject({ photo, edit: { photo: retake } });
    reopened.store.cancelEdit(id);
    await settle();
    expect(reopened.draft(id)).toMatchObject({ photo, edit: null });
    expect(phone.storage.photos.size).toBe(1);

    reopened.store.editPhoto(id, retake);
    reopened.store.saveEdit(id);
    await settle();
    expect(reopened.draft(id)).toMatchObject({ photo: retake, sync: "saved" });
    expect(phone.storage.photos.size).toBe(1);
    expect([...server.photos.values()]).toContainEqual(retake);
  });

  it("keeps the photo it showed when another device replaces it", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    const id = phone.store.capture({
      rawNote: "@Mary drew a model",
      rosterStudentId: "student_mary",
      photo,
    });
    await settle();
    const laptop = await openDevice(server);
    await settle();
    edited(laptop, id);
    savePhoto(phone.store, id, null);
    await settle();
    await laptop.refresh();
    expect(laptop.draft(id)).toMatchObject({
      photoState: "none",
      edit: { photo, content: { evidenceNote: EDITED } },
    });

    laptop.store.saveEdit(id);
    await settle();
    await phone.refresh();
    await settle();
    expect(phone.draft(id).photoState).toBe("none");
    expect(phone.drafts().find((draft) => draft.id !== id)).toMatchObject({
      photo,
      content: { evidenceNote: EDITED },
    });
  });

  it("goes with a draft the teacher deletes", async () => {
    const { laptop, id } = await phoneAndLaptop();
    edited(laptop, id).store.editPhoto(id, photo);
    laptop.store.discard(id);
    await settle();
    expect(laptop.drafts()).toEqual([]);
    expect(laptop.storage.unsynced.size).toBe(0);
    expect(laptop.storage.photos.size).toBe(0);
  });

  it("is dropped if it names a student who is being deleted", async () => {
    const { laptop, id } = await phoneAndLaptop();
    laptop.store.edit(id, { rosterStudentId: "student_jeff" });
    laptop.store.discardMatching(
      ({ rosterStudentId }) => rosterStudentId === "student_jeff"
    );
    expect(laptop.draft(id)).toMatchObject({
      edit: null,
      content: { rosterStudentId: "student_mary" },
    });
  });
});

describe("a capture still being written", () => {
  it("is kept apart for each student, and nowhere but this page", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    const { store } = phone;
    const before = store.getSnapshot();
    const redraw = vi.fn();
    store.subscribe(redraw);
    store.changeUnfinishedCapture(null, { text: "@Jeff re", markup: "@Jeff re" });
    store.changeUnfinishedCapture("student_mary", { text: "solved", photo });
    await settle(60_000);

    expect(store.unfinishedCapture(null)).toEqual({
      ...NOTHING_WRITTEN,
      text: "@Jeff re",
      markup: "@Jeff re",
      photo: null,
    });
    expect(store.unfinishedCapture("student_mary")).toMatchObject({
      text: "solved",
      photo,
    });
    expect(redraw).toHaveBeenCalledTimes(2);
    // The drafts did not change, so nothing that lists them has to redraw.
    expect(store.getSnapshot()).toBe(before);
    // The privacy page says this exists only on the page until Capture.
    expect(phone.storage.unsynced.size).toBe(0);
    expect(phone.storage.photos.size).toBe(0);
    expect(server.saves).not.toHaveBeenCalled();
    expect(server.savedPhotos).not.toHaveBeenCalled();
  });

  it("counts as work to lose once it says something", async () => {
    const { store } = await openDevice(createDraftServer());
    store.changeUnfinishedCapture(null, { text: "  ", markup: "  " });
    expect(store.atRisk.captures).toBe(0);
    store.changeUnfinishedCapture(null, { text: "@Mary", markup: "@Mary" });
    store.changeUnfinishedCapture("student_mary", { photo });
    expect(store.atRisk.captures).toBe(2);
    store.changeUnfinishedCapture(null, NOTHING_WRITTEN);
    expect(store.atRisk.captures).toBe(1);
  });

  it("is gone once the page closes, and cannot be started again", async () => {
    const { store } = await openDevice(createDraftServer());
    store.changeUnfinishedCapture(null, { text: "@Mary", markup: "@Mary" });
    await store.close();
    expect(store.unfinishedCapture(null)).toEqual(NOTHING_WRITTEN);
    store.changeUnfinishedCapture(null, { text: "@Mary", markup: "@Mary" });
    expect(store.unfinishedCapture(null)).toEqual(NOTHING_WRITTEN);
  });
});

describe("a browser without the draft code", () => {
  async function phoneAndUnconnectedLaptop() {
    const server = createDraftServer();
    const phone = await openDevice(server);
    const id = captureOn(phone);
    await settle();
    const laptop = await openDevice(server, undefined, { isConnected: false });
    return { server, phone, laptop, id };
  }

  it("says how many drafts are waiting without showing any", async () => {
    const { laptop } = await phoneAndUnconnectedLaptop();
    expect(laptop.store.getSnapshot()).toMatchObject({
      status: "ready",
      connection: "needed",
      lockedDrafts: 1,
      drafts: [],
    });
    expect(laptop.store.code).toBeNull();
  });

  it("still captures, reviews and approves its own drafts", async () => {
    const { server, laptop } = await phoneAndUnconnectedLaptop();
    const id = captureOn(laptop, "@Jeff read aloud");
    saveChange(laptop.store, id, { evidenceNote: "Read a page aloud." });
    await settle(60_000);
    expect(laptop.draft(id).sync).toBe("waiting");
    expect(server.rows.has(id)).toBe(false);

    await expect(approveOn(laptop, id)).resolves.toEqual({ success: true });
    expect(server.state(id)).toEqual({ status: "ended", as: "approved" });
  });

  it("keeps its own drafts through a reload", async () => {
    const { server, laptop } = await phoneAndUnconnectedLaptop();
    const id = captureOn(laptop, "@Jeff read aloud");
    await settle();
    const reopened = await openDevice(server, laptop.storage, {
      isConnected: false,
    });
    expect(reopened.drafts()).toMatchObject([{ id, sync: "waiting" }]);
  });

  it("opens waiting drafts and sends its own once connected", async () => {
    const { phone, laptop, id } = await phoneAndUnconnectedLaptop();
    const ownId = captureOn(laptop, "@Jeff read aloud");
    await expect(laptop.store.connect("nonsense")).resolves.toBe("wrong");
    expect(laptop.store.getSnapshot().connection).toBe("needed");

    const connecting = laptop.store.connect(phone.store.code!);
    await settle();
    await expect(connecting).resolves.toBe("connected");
    expect(laptop.store.getSnapshot()).toMatchObject({
      connection: "connected",
      lockedDrafts: 0,
    });
    expect(laptop.drafts().map((draft) => draft.id).sort()).toEqual(
      [id, ownId].sort()
    );
    await phone.refresh();
    expect(phone.draft(ownId).content.rawNote).toBe("@Jeff read aloud");
  });

  it("starts over without touching its own drafts", async () => {
    const { phone, laptop } = await phoneAndUnconnectedLaptop();
    const ownId = captureOn(laptop, "@Jeff read aloud");
    const refused = laptop.store.startOver({ deleteDrafts: false });
    await settle();
    await expect(refused).resolves.toBe("drafts_waiting");
    expect(laptop.store.getSnapshot().lockedDrafts).toBe(1);

    const starting = laptop.store.startOver({ deleteDrafts: true });
    await settle();
    await expect(starting).resolves.toBe("started");
    expect(laptop.drafts()).toMatchObject([{ id: ownId, sync: "saved" }]);

    phone.access.connection = "needed";
    await phone.refresh();
    expect(phone.drafts()).toEqual([]);
  });

  it("does not take a draft it can no longer open for an expired one", async () => {
    const { phone, id } = await phoneAndUnconnectedLaptop();
    phone.access.connection = "needed";
    await phone.refresh();
    expect(phone.drafts()).toMatchObject([{ id }]);
    expect(phone.events).toEqual([]);
  });
});

describe("losing the connection", () => {
  it("keeps an offline capture through a reload and sends it later", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    phone.network.online = false;
    const id = captureOn(phone);
    saveChange(phone.store, id, { corrections: { topic: "fractions" } });
    await settle();
    expect(phone.draft(id).sync).toBe("waiting");
    expect(server.rows.size).toBe(0);

    const reopened = await openDevice(server, phone.storage);
    await settle();
    expect(reopened.draft(id)).toMatchObject({
      sync: "saved",
      content: { corrections: { topic: "fractions" } },
    });
    expect(server.rows.size).toBe(1);
    expect(phone.storage.unsynced.size).toBe(0);
  });

  it("shows this device's work while the list cannot be loaded", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server, undefined, { online: false });
    expect(phone.store.getSnapshot().status).toBe("unavailable");
    const id = captureOn(phone);
    await settle();
    expect(phone.draft(id).sync).toBe("waiting");

    phone.network.online = true;
    await settle(20_000);
    expect(phone.store.getSnapshot().status).toBe("ready");
    expect(phone.draft(id).sync).toBe("saved");
  });

  it("recognizes its own save when the reply was lost", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    phone.network.loseReplies = true;
    const id = captureOn(phone);
    await settle(100);
    saveChange(phone.store, id, { evidenceNote: "Changed after the lost reply." });
    await settle(1_000);
    phone.network.loseReplies = false;
    await settle(10_000);

    expect(phone.draft(id)).toMatchObject({
      sync: "saved",
      remoteChanges: 0,
    });
    expect(server.state(id)).toMatchObject({
      draft: { content: { evidenceNote: "Changed after the lost reply." } },
    });
  });

  it("recognizes a lost save after the page is reopened", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    phone.network.loseReplies = true;
    const id = captureOn(phone);
    await settle(100);
    saveChange(phone.store, id, { evidenceNote: "Changed before closing." });

    const reopened = await openDevice(server, phone.storage);
    await settle();
    expect(reopened.draft(id)).toMatchObject({
      sync: "saved",
      content: { evidenceNote: "Changed before closing." },
    });
  });

  it("slows its retries while nothing answers", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    const save = vi.fn().mockRejectedValue(new DraftTransportError("unreachable"));
    const store = new DraftStore(
      () => ({ ...server.connect().vault, save }),
      phone.storage.openPage
    );
    void store.start();
    store.capture({ rawNote: "@Mary read aloud", rosterStudentId: null });
    await settle(10 * 60_000);
    expect(save.mock.calls.length).toBeLessThan(18);
    expect(save.mock.calls.length).toBeGreaterThan(10);
  });

  it("says when neither the server nor this browser has the work", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    phone.network.online = false;
    phone.storage.settings.works = false;
    captureOn(phone);
    await settle();
    expect(phone.store.getSnapshot().keepsUnsyncedWork).toBe(false);
    expect(phone.store.atRisk.drafts).toBe(1);
  });

  it("does not clear one draft’s storage warning when another write succeeds", async () => {
    const phone = await openDevice(createDraftServer(), createBrowserStorage(), { online: false });
    phone.storage.settings.works = false;
    const id = captureOn(phone);
    await settle();
    phone.storage.settings.works = true;
    captureOn(phone, "@Mary read aloud.");
    await settle();
    expect(phone.store.getSnapshot().keepsUnsyncedWork).toBe(false);
    saveChange(phone.store, id, { evidenceNote: "Revised." });
    await settle();
    expect(phone.store.getSnapshot().keepsUnsyncedWork).toBe(true);
  });

  it("stops asking the server about a draft it refused until it changes", async () => {
    const server = createDraftServer();
    const save = vi
      .fn()
      .mockResolvedValue({ status: "rejected", error: "Too many drafts." });
    const store = new DraftStore(
      () => ({ ...server.connect().vault, save }),
      createBrowserStorage().openPage
    );
    void store.start();
    await settle();
    const id = store.capture({ rawNote: "@Mary read", rosterStudentId: null });
    await settle(60_000);
    expect(save).toHaveBeenCalledOnce();
    expect(store.getSnapshot().drafts[0]).toMatchObject({
      sync: "waiting",
      syncError: "Too many drafts.",
    });
    saveChange(store, id, { evidenceNote: "Read a page aloud." });
    await settle();
    expect(save).toHaveBeenCalledTimes(2);
  });
});

describe("approving a capture without a draft", () => {
  const ready = {
    rawNote: "@Mary solved fractions #math",
    rosterStudentId: "student_mary",
    photo,
  };

  function approveCaptureOn({ store, approve }: Device) {
    const submit = vi.fn(
      async (_content: DraftContent, approved: ApprovedVersion) =>
        approve(approved.sourceDraftId)(approved)
    );
    return { submit, ...store.approveCapture(ready, submit) };
  }

  it("saves it without sending a draft or listing one", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    const counts: number[] = [];
    phone.store.subscribe(() => counts.push(phone.drafts().length));

    const { id, result, submit } = approveCaptureOn(phone);
    expect(phone.storage.unsynced.get(id)?.content.rawNote).toBe(ready.rawNote);
    expect(phone.store.atRisk.drafts).toBe(1);
    await settle();

    await expect(result).resolves.toEqual({ success: true });
    expect(submit).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        rawNote: ready.rawNote,
        evidenceNote: "solved fractions #math",
      }),
      { sourceDraftId: id, versionId: undefined, draftRevision: 0, photo }
    );
    expect(counts.every((count) => count === 0)).toBe(true);
    expect(server.saves).not.toHaveBeenCalled();
    expect(server.savedPhotos).not.toHaveBeenCalled();
    expect(server.state(id)).toEqual({ status: "ended", as: "approved" });
    expect(phone.storage.unsynced.size + phone.storage.photos.size).toBe(0);
    expect(phone.store.atRisk).toMatchObject({ drafts: 0, photos: 0 });
  });

  it("becomes a draft with its photo when the save is not confirmed", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    phone.network.online = false;
    const { id, result } = approveCaptureOn(phone);
    await settle(100);

    await expect(result).resolves.toMatchObject({ success: false });
    expect(phone.draft(id)).toMatchObject({
      isApproving: false,
      approvalError: expect.stringContaining("couldn’t confirm"),
      photoState: "ready",
      content: { rawNote: ready.rawNote, rosterStudentId: "student_mary" },
    });
    expect(phone.events).toEqual([{ type: "approval_failed", id }]);

    phone.network.online = true;
    await settle(10_000);
    expect(phone.draft(id).sync).toBe("saved");
    expect(server.photos.size).toBe(1);
    await expect(approveOn(phone, id)).resolves.toEqual({ success: true });
  });

  it("is never saved twice when only the answer was lost", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    phone.network.loseReplies = true;
    const { id, result } = approveCaptureOn(phone);
    await settle(100);
    await expect(result).resolves.toMatchObject({ success: false });

    phone.network.loseReplies = false;
    await settle(10_000);
    expect(server.state(id)).toEqual({ status: "ended", as: "approved" });
    expect(phone.draft(id).endedAs).toBe("approved");
  });

  it("is a draft after the page closes in the middle of saving", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    void phone.store.approveCapture(ready, () => new Promise<never>(() => undefined));
    await settle(100);

    const reopened = await openDevice(server, phone.storage);
    await settle();
    expect(reopened.drafts()).toMatchObject([
      { content: { rawNote: ready.rawNote }, photoState: "ready", sync: "saved" },
    ]);
  });

  it("is sent only once this browser has the note and the photo", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    phone.storage.settings.writeMs = 300;
    const { id, result, submit } = approveCaptureOn(phone);
    const stored = () => [phone.storage.unsynced.size, phone.storage.photos.size];

    await settle(299);
    expect(submit).not.toHaveBeenCalled();
    expect(phone.store.atRisk.storing).toBe(1);

    submit.mockImplementationOnce(async (_content, approved) => {
      expect(stored()).toEqual([1, 1]);
      return phone.approve(id)(approved);
    });
    await settle(1);
    expect(submit).toHaveBeenCalledOnce();
    expect(phone.store.atRisk.storing).toBe(0);

    await settle();
    await expect(result).resolves.toEqual({ success: true });
    expect(stored()).toEqual([0, 0]);
  });

  it("is a draft with its photo when the page closes during a slow save", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    phone.storage.settings.writeMs = 300;
    const submit = vi.fn(() => new Promise<never>(() => undefined));
    void phone.store.approveCapture(ready, submit);
    await vi.waitUntil(() => submit.mock.calls.length > 0);
    // Nothing warns about leaving from here on, so nothing may be lost.
    expect(phone.store.atRisk.storing).toBe(0);

    phone.storage.settings.writeMs = 0;
    const reopened = await openDevice(server, phone.storage);
    await settle();
    expect(reopened.drafts()).toMatchObject([
      { content: { rawNote: ready.rawNote }, photo, sync: "saved" },
    ]);
  });

  it("does not wait for storage that refuses", async () => {
    const phone = await openDevice(createDraftServer());
    phone.storage.settings.works = false;
    const { result, submit } = approveCaptureOn(phone);
    await settle(0);
    expect(submit).toHaveBeenCalledOnce();
    // Only this page has it, so leaving has to warn until the save is confirmed.
    expect(phone.store.getSnapshot().keepsUnsyncedWork).toBe(false);
    expect(phone.store.atRisk).toMatchObject({ drafts: 1, unkeptPhotos: 1 });
    await settle();
    await expect(result).resolves.toEqual({ success: true });
    expect(phone.store.getSnapshot().keepsUnsyncedWork).toBe(true);
    expect(phone.store.atRisk).toMatchObject({ drafts: 0, unkeptPhotos: 0 });
  });

  it("goes ahead when storage never answers, and still warns about leaving", async () => {
    const phone = await openDevice(createDraftServer());
    phone.storage.settings.writeMs = Infinity;
    const { result, submit } = approveCaptureOn(phone);
    await settle(1_900);
    expect(submit).not.toHaveBeenCalled();
    await settle(110);
    expect(submit).toHaveBeenCalledOnce();
    expect(phone.store.atRisk.storing).toBe(1);

    await settle();
    await expect(result).resolves.toEqual({ success: true });
    expect(phone.store.atRisk.storing).toBe(0);
  });

  it("leaves nothing behind when storage answers after the save", async () => {
    const phone = await openDevice(createDraftServer());
    phone.storage.settings.writeMs = 5_000;
    const { result } = approveCaptureOn(phone);
    await settle(3_000);
    await expect(result).resolves.toEqual({ success: true });
    await settle(10_000);
    expect(phone.storage.unsynced.size + phone.storage.photos.size).toBe(0);
    expect(phone.drafts()).toEqual([]);
  });

  it("sends nothing when the teacher signs out before it is stored", async () => {
    const phone = await openDevice(createDraftServer());
    phone.storage.settings.writeMs = 300;
    const { result, submit } = approveCaptureOn(phone);
    await settle(100);
    await phone.store.close();
    await settle();
    await expect(result).resolves.toMatchObject({ success: false });
    expect(submit).not.toHaveBeenCalled();
  });

  it("warns about leaving when only this page has the photo", async () => {
    const phone = await openDevice(createDraftServer());
    phone.storage.settings.works = false;
    const { result } = approveCaptureOn(phone);
    await settle(1);
    expect(phone.store.atRisk.unkeptPhotos).toBe(1);
    await settle();
    await result;
    expect(phone.store.atRisk.unkeptPhotos).toBe(0);
  });
});

describe("approving", () => {
  it("keeps an offline correction when a different device approved", async () => {
    const { phone, laptop, id } = await phoneAndLaptop();
    phone.network.online = false;
    saveChange(phone.store, id, { evidenceNote: "Corrected on phone." });
    await expect(approveOn(phone, id)).resolves.toMatchObject({ success: false });
    await approveOn(laptop, id);
    phone.network.online = true;
    await phone.refresh();
    expect(phone.draft(id).endedAs).toBe("approved");
    expect(phone.storage.unsynced.get(id)?.content.evidenceNote).toBe("Corrected on phone.");
    expect(phone.store.atRisk.drafts).toBe(1);
  });

  it("persists an undo across a lost response and reload", async () => {
    const { server, phone, laptop, id } = await phoneAndLaptop();
    const original = phone.draft(id).content.evidenceNote;
    phone.network.loseReplies = true;
    saveChange(phone.store, id, { evidenceNote: "Intermediate." });
    await settle();
    saveChange(phone.store, id, { evidenceNote: original });
    expect(phone.draft(id).sync).not.toBe("saved");
    expect(phone.storage.unsynced.get(id)?.content.evidenceNote).toBe(original);
    await phone.store.close();
    await openDevice(server, phone.storage);
    await settle();
    await laptop.refresh();
    expect(laptop.draft(id).content.evidenceNote).toBe(original);
  });

  it("waits until an edit is saved or cancelled", async () => {
    const { server, laptop, id } = await phoneAndLaptop();
    laptop.store.edit(id, { evidenceNote: "Unsaved." });
    await expect(approveOn(laptop, id)).resolves.toMatchObject({ success: false });
    expect(server.state(id).status).toBe("changed");
    expect(laptop.draft(id).edit).not.toBeNull();
  });

  it("tells the server which version of which capture was approved", async () => {
    const { server, phone, laptop, id } = await phoneAndLaptop();
    saveChange(phone.store, id, { evidenceNote: "Written on the phone." });
    await settle();
    laptop.network.online = false;
    saveChange(laptop.store, id, { evidenceNote: "Written on the laptop." });
    laptop.store.editPhoto(id, photo);
    laptop.store.saveEdit(id);
    laptop.network.online = true;
    await laptop.refresh();

    const approved = async (draftId: string) => {
      const submit = vi.fn(laptop.approve(draftId));
      const { content } = laptop.draft(draftId);
      const approval = laptop.store.approve(draftId, content, submit);
      await settle();
      expect(await approval).toEqual({ success: true });
      return submit.mock.calls;
    };
    const version = laptop.drafts().find((draft) => draft.id !== id)!;
    expect(await approved(id)).toEqual([
      [{ sourceDraftId: id, versionId: undefined, draftRevision: 2 }],
    ]);
    expect(await approved(version.id)).toEqual([
      [{ sourceDraftId: id, versionId: version.id, draftRevision: 1, photo }],
    ]);
    expect(server.state(version.id)).toEqual({ status: "ended", as: "approved" });
  });

  it("waits for a photo that has not arrived, which approving would erase", async () => {
    const server = createDraftServer();
    server.limits.photos = 0;
    const phone = await openDevice(server);
    const id = phone.store.capture({
      rawNote: "@Mary solved fractions",
      rosterStudentId: "student_mary",
      photo,
    });
    await settle();
    const laptop = await openDevice(server);
    expect(laptop.draft(id).photoState).toBe("elsewhere");
    await expect(approveOn(laptop, id)).resolves.toMatchObject({
      success: false,
      error: expect.stringContaining("photo is not here yet"),
    });
    expect(laptop.draft(id)).toMatchObject({ isApproving: false, endedAs: null });
    expect(server.state(id).status).toBe("changed");
  });

  it("holds the draft still while it is running, and says why it failed", async () => {
    const { laptop, id } = await phoneAndLaptop();
    laptop.network.online = false;
    const approval = laptop.store.approve(
      id,
      laptop.draft(id).content,
      laptop.approve(id)
    );
    expect(laptop.draft(id).isApproving).toBe(true);
    laptop.store.edit(id, { evidenceNote: "Typed while approving." });
    expect(laptop.draft(id).edit).toBeNull();
    await settle();
    await approval;
    expect(laptop.draft(id)).toMatchObject({
      isApproving: false,
      approvalError: expect.stringContaining("couldn’t confirm"),
    });
    expect(laptop.events).toEqual([{ type: "approval_failed", id }]);

    laptop.store.edit(id, { evidenceNote: "Typed after it failed." });
    expect(laptop.draft(id)).toMatchObject({
      approvalError: "",
      edit: { content: { evidenceNote: "Typed after it failed." } },
    });
  });

  it("offers a way on when the other version is already evidence", async () => {
    const { server, phone, laptop, id } = await phoneAndLaptop();
    saveChange(phone.store, id, { evidenceNote: "Written on the phone." });
    await settle();
    laptop.network.online = false;
    saveChange(laptop.store, id, { evidenceNote: "Written on the laptop." });
    laptop.network.online = true;
    await laptop.refresh();
    await approveOn(phone, id);
    await laptop.refresh();

    const [version] = laptop.drafts();
    expect(version.content.versionOf).toBe(id);
    const refused = laptop.store.approve(version.id, version.content, async () => ({
      success: false,
      otherVersionSaved: true,
      error: "Another version is already saved.",
    }));
    await settle();
    await refused;
    expect(laptop.draft(version.id).endedAs).toBe("approved");

    const copyId = laptop.store.keepAsNew(version.id)!;
    await settle();
    expect(laptop.drafts()).toMatchObject([
      {
        id: copyId,
        endedAs: null,
        sync: "saved",
        content: { evidenceNote: "Written on the laptop.", versionOf: null },
      },
    ]);
    // The old version was still open on the server, so it had to be ended there.
    expect(server.state(version.id)).toEqual({ status: "ended", as: "discarded" });
  });

  it("ends the draft on every device", async () => {
    const { phone, laptop, id } = await phoneAndLaptop();
    await expect(approveOn(laptop, id)).resolves.toEqual({ success: true });
    expect(laptop.drafts()).toEqual([]);
    expect(laptop.events).toEqual([
      { type: "removed", id, reason: "approved", here: true },
    ]);

    await phone.refresh();
    expect(phone.drafts()).toEqual([]);
    expect(phone.events).toEqual([
      { type: "removed", id, reason: "approved", here: false },
    ]);
  });

  it("does not approve over a change the teacher has not seen", async () => {
    const { server, phone, laptop, id } = await phoneAndLaptop();
    saveChange(phone.store, id, { rosterStudentId: "student_jeff" });
    await settle();

    await expect(approveOn(laptop, id)).resolves.toMatchObject({
      success: false,
      error: expect.stringContaining("changed on another device"),
    });
    expect(server.state(id).status).toBe("changed");
    expect(laptop.draft(id).content.rosterStudentId).toBe("student_jeff");
    await expect(approveOn(laptop, id)).resolves.toEqual({ success: true });
  });

  it("approves a change whose save was still on its way", async () => {
    const { server, laptop, id } = await phoneAndLaptop();
    saveChange(laptop.store, id, { evidenceNote: "Final wording." });
    expect(laptop.draft(id).sync).toBe("saving");
    await expect(approveOn(laptop, id)).resolves.toEqual({ success: true });
    // The capture and the change. Approval itself saves no draft.
    expect(server.saves).toHaveBeenCalledTimes(2);
    expect(server.state(id)).toEqual({ status: "ended", as: "approved" });
  });

  it("approves a draft whose first save never got through", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    phone.network.online = false;
    const id = captureOn(phone);
    await settle(100);
    phone.network.online = true;
    await expect(approveOn(phone, id)).resolves.toEqual({ success: true });
    expect(server.state(id)).toEqual({ status: "ended", as: "approved" });
  });

  it("gets past its own save whose reply was lost", async () => {
    const { laptop, id } = await phoneAndLaptop();
    laptop.network.loseReplies = true;
    saveChange(laptop.store, id, { evidenceNote: "Final wording." });
    await settle(800);
    laptop.network.loseReplies = false;
    await expect(approveOn(laptop, id)).resolves.toEqual({ success: true });
  });

  it("accepts an ending when there were no local corrections", async () => {
    const { laptop, id } = await phoneAndLaptop();
    laptop.network.loseReplies = true;
    await expect(approveOn(laptop, id)).resolves.toMatchObject({
      error: expect.stringContaining("couldn’t confirm"),
    });
    expect(laptop.drafts()).toHaveLength(1);
    laptop.events.length = 0;

    laptop.network.loseReplies = false;
    await laptop.refresh();
    expect(laptop.drafts()).toEqual([]);
    expect(laptop.events).toEqual([
      { type: "removed", id, reason: "approved", here: false },
    ]);
  });

  it("keeps work the approved version did not include", async () => {
    const { server, phone, laptop, id } = await phoneAndLaptop();
    phone.network.online = false;
    saveChange(phone.store, id, { evidenceNote: "Added on the phone." });
    await settle();
    await approveOn(laptop, id);

    phone.network.online = true;
    await phone.refresh();
    expect(phone.draft(id).endedAs).toBe("approved");

    const { capturedAt } = phone.draft(id);
    const copyId = phone.store.keepAsNew(id);
    await settle();
    expect(phone.drafts()).toMatchObject([
      {
        id: copyId,
        capturedAt,
        sync: "saved",
        endedAs: null,
        content: { evidenceNote: "Added on the phone." },
      },
    ]);
    expect(server.state(id)).toEqual({ status: "ended", as: "approved" });
  });
});

describe("deleting", () => {
  it("removes the draft at once and everywhere", async () => {
    const { phone, laptop, id } = await phoneAndLaptop();
    laptop.store.discard(id);
    expect(laptop.drafts()).toEqual([]);
    await settle();
    await phone.refresh();
    expect(phone.drafts()).toEqual([]);
  });

  it("finishes an offline deletion after a reload", async () => {
    const { server, laptop, id } = await phoneAndLaptop();
    laptop.network.online = false;
    laptop.store.discard(id);
    await settle();
    const reopened = await openDevice(server, laptop.storage);
    expect(reopened.drafts()).toEqual([]);
    await settle();
    expect(server.state(id)).toEqual({ status: "ended", as: "discarded" });
  });

  it("brings the draft back when newer work exists elsewhere", async () => {
    const { phone, laptop, id } = await phoneAndLaptop();
    saveChange(phone.store, id, { evidenceNote: "Newer wording." });
    await settle();
    laptop.store.discard(id);
    await settle();
    expect(laptop.draft(id).content.evidenceNote).toBe("Newer wording.");
    expect(laptop.events.at(-1)).toEqual({ type: "restored", id });
  });

  it("does not contact the server about a capture it never sent", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    phone.network.online = false;
    const id = captureOn(phone);
    phone.store.discard(id);
    expect(phone.drafts()).toEqual([]);
    phone.network.online = true;
    await settle(10_000);
    // The first save had already left, so the deletion has to follow it.
    expect(server.state(id).status).toBe("ended");
  });
});

describe("expiring", () => {
  it("removes a draft seven days after its capture, edited or not", async () => {
    const { phone, id } = await phoneAndLaptop();
    await settle(DRAFT_LIFETIME_MS - 60_000);
    saveChange(phone.store, id, { evidenceNote: "Edited in the last minute." });
    await settle(1_000);
    expect(phone.drafts()).toHaveLength(1);
    await settle(60_000);
    expect(phone.drafts()).toEqual([]);
    expect(phone.events.at(-1)).toMatchObject({ reason: "expired", here: false });
  });

  it("does not resume expired work from this browser", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    phone.network.online = false;
    captureOn(phone);
    await settle();
    vi.setSystemTime(Date.now() + DRAFT_LIFETIME_MS);
    const reopened = await openDevice(server, phone.storage);
    expect(reopened.drafts()).toEqual([]);
  });
});

describe("photos", () => {
  const captureWithPhoto = (device: Awaited<ReturnType<typeof openDevice>>) =>
    device.store.capture({
      rawNote: "@Mary drew a model",
      rosterStudentId: "student_mary",
      photo,
    });

  it("arrive on another device and stay there without a connection", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    const id = captureWithPhoto(phone);
    expect(phone.draft(id).sync).toBe("saving");
    await settle();
    expect(phone.draft(id)).toMatchObject({ photoState: "ready", sync: "saved" });
    expect(phone.store.atRisk.photos).toBe(0);

    const laptop = await openDevice(server);
    await settle();
    expect(laptop.draft(id)).toMatchObject({ photoState: "ready", photo });
    const reopened = await openDevice(server, laptop.storage, { online: false });
    await settle();
    expect(reopened.storage.photos.size).toBe(1);
  });

  it("are sent once, however often the text changes", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    const id = captureWithPhoto(phone);
    await settle();
    for (const evidenceNote of ["Drew a model.", "Drew an area model."]) {
      saveChange(phone.store, id, { evidenceNote });
      await settle();
    }
    await phone.refresh();
    const reopened = await openDevice(server, phone.storage);
    await settle();
    expect(reopened.draft(id).photoState).toBe("ready");
    expect(server.saves).toHaveBeenCalledTimes(3);
    expect(server.savedPhotos).toHaveBeenCalledOnce();
  });

  it("retains the only photo and its note across an offline restart", async () => {
    const server = createDraftServer();
    server.limits.photos = 0;
    const phone = await openDevice(server);
    const id = captureWithPhoto(phone);
    await settle();
    await phone.store.close();
    const next = await openDevice(server, phone.storage, { online: false });
    expect(next.draft(id).photo).toEqual(photo);
    expect(next.store.atRisk.photos).toBe(1);
    server.limits.photos = 100;
    next.network.online = true;
    await next.refresh();
    expect(server.photos.size).toBe(1);
    expect(next.storage.unsynced.size).toBe(0);
  });

  it("recovers the source photo when a conflict splits during download", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    const id = captureWithPhoto(phone);
    await settle();
    const connection = server.connect();
    connection.vault.loadPhoto = () => new Promise(() => {});
    const storage = createBrowserStorage();
    const laptop = new DraftStore(connection.openVault, storage.openPage);
    const started = laptop.start();
    await settle();
    await started;
    saveChange(phone.store, id, { evidenceNote: "Phone version." });
    await settle();
    saveChange(laptop, id, { evidenceNote: "Laptop version." });
    await settle();
    const copy = laptop.getSnapshot().drafts.find((draft) => draft.id !== id)!;
    expect(copy.photoState).not.toBe("none");
    expect(copy.sync).not.toBe("saved");
    await laptop.close();
    const reopened = await openDevice(server, storage);
    await settle();
    expect(reopened.draft(copy.id).photo).toEqual(photo);
    expect(reopened.draft(copy.id).content.photoId).not.toBe(phone.draft(id).content.photoId);
    expect(server.photos.size).toBe(2);
  });

  it.each(["removes it", "deletes the draft", "approves the draft"])(
    "do not hold up a copy once another device %s",
    async (how) => {
      const server = createDraftServer();
      const phone = await openDevice(server);
      const id = captureWithPhoto(phone);
      await settle();
      // The laptop reads the draft, then loses its connection before the photo.
      const connection = server.connect();
      const loadPhoto = connection.vault.loadPhoto;
      connection.vault.loadPhoto = async () => {
        throw new DraftTransportError("unreachable");
      };
      const laptop = new DraftStore(
        connection.openVault,
        createBrowserStorage().openPage
      );
      void laptop.start();
      await settle();
      connection.network.online = false;
      saveChange(laptop, id, { evidenceNote: "Written on the laptop." });
      await settle();

      if (how === "removes it") savePhoto(phone.store, id, null);
      else if (how === "deletes the draft") phone.store.discard(id);
      else await approveOn(phone, id);
      await settle();
      connection.network.online = true;
      connection.vault.loadPhoto = loadPhoto;
      await settle(60_000);
      void laptop.refresh();
      await settle();
      if (laptop.getSnapshot().drafts[0].endedAs) laptop.keepAsNew(id);
      await settle();

      const kept = laptop
        .getSnapshot()
        .drafts.find((draft) => draft.id !== id);
      expect(kept).toMatchObject({
        sync: "saved",
        photoState: "none",
        content: { evidenceNote: "Written on the laptop.", photoId: null },
      });
      expect(server.state(kept!.id).status).toBe("changed");
      await laptop.close();
    }
  );

  it("do not hold up a copy made by a save until the next refresh", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    const id = captureWithPhoto(phone);
    await settle();
    const connection = server.connect();
    const loadPhoto = connection.vault.loadPhoto;
    connection.vault.loadPhoto = async () => null;
    const laptop = new DraftStore(
      connection.openVault,
      createBrowserStorage().openPage
    );
    void laptop.start();
    await settle();
    savePhoto(phone.store, id, null);
    await settle();
    connection.vault.loadPhoto = loadPhoto;

    // The laptop learns of the removal from the answer to its own save.
    saveChange(laptop, id, { evidenceNote: "Written on the laptop." });
    await settle();
    expect(
      laptop.getSnapshot().drafts.find((draft) => draft.id !== id)
    ).toMatchObject({
      sync: "saved",
      photoState: "none",
      content: { evidenceNote: "Written on the laptop.", photoId: null },
    });
    await laptop.close();
  });

  it("keep a copy waiting while another device can still send them", async () => {
    const server = createDraftServer();
    server.limits.photos = 0;
    const phone = await openDevice(server);
    const id = captureWithPhoto(phone);
    await settle();
    const laptop = await openDevice(server);
    saveChange(phone.store, id, { evidenceNote: "Written on the phone." });
    await settle();
    saveChange(laptop.store, id, { evidenceNote: "Written on the laptop." });
    await settle(60_000);
    await laptop.refresh();
    const copy = laptop.drafts().find((draft) => draft.id !== id)!;
    expect(copy).toMatchObject({ photoState: "elsewhere", sync: "waiting" });

    server.limits.photos = 100;
    await phone.refresh();
    await laptop.refresh();
    await settle();
    expect(laptop.draft(copy.id)).toMatchObject({ photo, sync: "saved" });
  });

  it("finish syncing after the page that took them closed too soon", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    const id = captureWithPhoto(phone);
    // The text arrives and the page is gone before its photo is sent.
    await vi.advanceTimersByTimeAsync(25);
    phone.network.online = false;
    void phone.store.close();
    await settle();
    expect(server.photos.size).toBe(0);
    const laptop = await openDevice(server);
    expect(laptop.draft(id)).toMatchObject({
      photoState: "elsewhere",
      sync: "saved",
    });

    await openDevice(server, phone.storage);
    await settle();
    await laptop.refresh();
    await settle();
    expect(laptop.draft(id).photoState).toBe("ready");
  });

  it("wait out a lost connection", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    phone.network.online = false;
    const id = captureWithPhoto(phone);
    await settle();
    expect(phone.draft(id)).toMatchObject({ sync: "waiting" });
    expect(phone.store.atRisk).toMatchObject({ drafts: 1, photos: 1 });
    phone.network.online = true;
    await settle(60_000);
    expect(phone.draft(id).sync).toBe("saved");
    expect(server.photos.size).toBe(1);
  });

  it("stay here without holding up other drafts when there is no room", async () => {
    const server = createDraftServer();
    server.limits.photos = 0;
    const phone = await openDevice(server);
    const id = captureWithPhoto(phone);
    const otherId = captureOn(phone, "@Jeff read aloud");
    await settle(60_000);
    expect(phone.draft(id)).toMatchObject({
      sync: "waiting",
      isPhotoWaiting: true,
      syncError: "Too many photos.",
    });
    expect(phone.draft(otherId).sync).toBe("saved");
    expect(server.savedPhotos).toHaveBeenCalledOnce();

    server.limits.photos = 1;
    await phone.refresh();
    await settle();
    expect(phone.draft(id)).toMatchObject({ sync: "saved", syncError: "" });
  });

  it("replace the one other devices already have", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    const id = captureWithPhoto(phone);
    await settle();
    const laptop = await openDevice(server);
    await settle();
    const retake = { ...photo, width: 9 };
    savePhoto(laptop.store, id, retake);
    await settle();
    await phone.refresh();
    await settle();
    expect(phone.draft(id).photo).toEqual(retake);
    expect(phone.storage.photos.size).toBe(1);
  });

  it("keeps the only copy of an upload removed on another device", async () => {
    const server = createDraftServer();
    server.limits.photos = 0;
    const phone = await openDevice(server);
    const id = captureWithPhoto(phone);
    await settle();
    const laptop = await openDevice(server);
    savePhoto(laptop.store, id, null);
    await settle();
    await phone.refresh();
    expect(phone.draft(id).photoState).toBe("none");
    expect(phone.drafts().find((draft) => draft.content.versionOf === id)?.photo).toEqual(photo);
    expect(phone.store.atRisk.photos).toBe(1);
  });

  it("are deleted from the device when they are removed anywhere", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    const id = captureWithPhoto(phone);
    await settle();
    const laptop = await openDevice(server);
    savePhoto(laptop.store, id, null);
    await settle();
    expect(phone.storage.photos.size).toBe(1);
    await phone.refresh();
    expect(phone.draft(id).photoState).toBe("none");
    expect(phone.storage.photos.size).toBe(0);
  });

  it("warn when this browser would not keep them, until they sync", async () => {
    const phone = await openDevice(createDraftServer());
    phone.storage.settings.works = false;
    phone.network.online = false;
    const id = captureOn(phone);
    savePhoto(phone.store, id, photo);
    await settle();
    expect(phone.draft(id).photoAtRisk).toBe(true);
    phone.network.online = true;
    await settle(60_000);
    expect(phone.draft(id).photoAtRisk).toBe(false);
  });

  it("are sent before signing out", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    captureWithPhoto(phone);
    const flushed = phone.store.flush(6_000);
    await settle(200);
    await flushed;
    expect(phone.store.atRisk).toMatchObject({ drafts: 0, photos: 0 });
    expect(server.photos.size).toBe(1);
  });
});

describe("deleting a student", () => {
  it("deletes the drafts that match, on every device", async () => {
    const { phone, laptop, id } = await phoneAndLaptop();
    const otherId = phone.store.capture({
      rawNote: "@Jeff read aloud",
      rosterStudentId: "student_jeff",
    });
    await settle();
    await laptop.refresh();

    laptop.store.discardMatching(
      ({ rosterStudentId }) => rosterStudentId === "student_mary"
    );
    expect(laptop.drafts().map((draft) => draft.id)).toEqual([otherId]);
    await settle();
    await phone.refresh();
    expect(() => phone.draft(id)).toThrow();
    expect(phone.drafts()).toHaveLength(1);
  });

  it("drops what was being written about them", async () => {
    const { store } = await openDevice(createDraftServer());
    for (const student of ["student_mary", "student_jeff"]) {
      store.changeUnfinishedCapture(student, { text: "solved", markup: "solved" });
    }
    store.discardMatching(
      ({ rosterStudentId }) => rosterStudentId === "student_mary"
    );
    expect(store.unfinishedCapture("student_mary")).toEqual(NOTHING_WRITTEN);
    expect(store.unfinishedCapture("student_jeff").text).toBe("solved");
  });
});

describe("leaving", () => {
  it("counts the drafts nobody could open if this is the only code", async () => {
    const { phone, laptop } = await phoneAndLaptop();
    expect(phone.store.atRisk.lockedOut).toBe(1);
    const connecting = laptop.store.connect(phone.store.code!);
    await settle();
    await connecting;
    await phone.store.close();
    expect(phone.store.code).toBeNull();
    expect(phone.store.getSnapshot().connection).toBe("unknown");
    expect(laptop.store.atRisk.lockedOut).toBe(1);
  });

  it("does not restore code or entries from a refresh after closing", async () => {
    const { laptop } = await phoneAndLaptop();
    const refresh = laptop.store.refresh();
    await settle(5);
    await laptop.store.close();
    await settle();
    await refresh;
    expect(laptop.store.code).toBeNull();
    expect(laptop.drafts()).toEqual([]);
  });

  it("sends waiting work before signing out", async () => {
    const { server, laptop, id } = await phoneAndLaptop();
    saveChange(laptop.store, id, { evidenceNote: "Typed just before leaving." });
    const flushed = laptop.store.flush(5_000);
    await settle(50);
    await flushed;
    expect(laptop.store.atRisk.drafts).toBe(0);
    expect(server.state(id)).toMatchObject({
      draft: { content: { evidenceNote: "Typed just before leaving." } },
    });
  });

  it("reports what would be lost when the server cannot be reached", async () => {
    const { laptop, id } = await phoneAndLaptop();
    laptop.network.online = false;
    saveChange(laptop.store, id, { evidenceNote: "Typed offline." });
    const flushed = laptop.store.flush(5_000);
    await settle(5_000);
    await flushed;
    expect(laptop.store.atRisk.drafts).toBe(1);
  });

  it("stops when another account is signed in", async () => {
    const server = createDraftServer();
    const list = vi.fn().mockRejectedValue(new DraftTransportError("other_account"));
    const store = new DraftStore(
      () => ({ ...server.connect().vault, list }),
      createBrowserStorage().openPage
    );
    const events: DraftEvent[] = [];
    store.onEvent((event) => events.push(event));
    await store.refresh();
    await settle(120_000);
    expect(events).toEqual([{ type: "other_account" }]);
    expect(list).toHaveBeenCalledOnce();
  });
});
