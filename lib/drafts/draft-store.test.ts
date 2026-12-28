import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DraftStore, type DraftEvent } from "./draft-store";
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

    phone.store.change(id, { corrections: { topic: "fractions" } });
    phone.store.change(id, {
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

  it("saves a capture at once and waits for a pause in typing", async () => {
    const server = createDraftServer();
    const phone = await openDevice(server);
    const id = captureOn(phone);
    expect(phone.draft(id).sync).toBe("saving");
    await settle(30);
    expect(phone.draft(id).sync).toBe("saved");

    for (const evidenceNote of ["S", "So", "Sol", "Solved"]) {
      phone.store.change(id, { evidenceNote });
      await settle(100);
    }
    expect(server.saves).toHaveBeenCalledTimes(1);
    await settle();
    expect(server.saves).toHaveBeenCalledTimes(2);
  });

});

describe("changing a draft on two devices at once", () => {
  async function changedOnBoth() {
    const devices = await phoneAndLaptop();
    const { phone, laptop, id } = devices;
    phone.store.change(id, { evidenceNote: "Written on the phone." });
    await settle();
    laptop.store.change(id, { corrections: { topic: "fractions" } });
    await settle();
    return devices;
  }

  it("splits on explicit save if the reviewed version changed during editing", async () => {
    const { phone, laptop, id } = await phoneAndLaptop();
    const base = laptop.draft(id);
    phone.store.change(id, { evidenceNote: "Phone edit." });
    await settle();
    await laptop.refresh();
    laptop.store.saveReview(base, { evidenceNote: "Laptop edit." });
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
    laptop.store.change(id, { evidenceNote: "Written on the laptop." });
    await settle();
    phone.store.change(id, { evidenceNote: "Written on the phone." });
    await settle();

    expect(phone.drafts().map((draft) => draft.photo)).toEqual([photo, photo]);
    const [first, second] = phone.drafts();
    expect(first.content.photoId).not.toBe(second.content.photoId);
  });

  it("does not split when both devices made the same change", async () => {
    const { phone, laptop, id } = await phoneAndLaptop();
    phone.store.change(id, { evidenceNote: "The same words." });
    await settle();
    laptop.store.change(id, { evidenceNote: "The same words." });
    await settle();
    expect(laptop.drafts()).toMatchObject([{ id, sync: "saved" }]);
    expect(laptop.events).toEqual([]);
  });

  it("keeps work a closed page left on an older version", async () => {
    const { server, phone, laptop, id } = await phoneAndLaptop();
    laptop.network.online = false;
    laptop.store.change(id, { evidenceNote: "Written on the laptop." });
    await settle();
    phone.store.change(id, { evidenceNote: "Written on the phone." });
    await settle();

    const reopened = await openDevice(server, laptop.storage);
    await settle();
    expect(
      reopened.drafts().map(({ content }) => content.evidenceNote).sort()
    ).toEqual(["Written on the laptop.", "Written on the phone."]);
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
    laptop.store.change(id, { evidenceNote: "Read a page aloud." });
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
    const starting = laptop.store.startOver();
    await settle();
    await expect(starting).resolves.toBe(true);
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
    phone.store.change(id, { corrections: { topic: "fractions" } });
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
    phone.store.change(id, { evidenceNote: "Changed after the lost reply." });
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
    phone.store.change(id, { evidenceNote: "Changed before closing." });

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
    phone.store.change(id, { evidenceNote: "Revised." });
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
    store.change(id, { evidenceNote: "Read a page aloud." });
    await settle();
    expect(save).toHaveBeenCalledTimes(2);
  });
});

describe("approving", () => {
  it("keeps an offline correction when a different device approved", async () => {
    const { phone, laptop, id } = await phoneAndLaptop();
    phone.network.online = false;
    phone.store.change(id, { evidenceNote: "Corrected on phone." });
    const failed = expect(phone.store.approve(
      id, phone.draft(id).content, phone.approve(id)
    )).rejects.toThrow();
    await settle();
    await failed;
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
    phone.store.change(id, { evidenceNote: "Intermediate." });
    await settle();
    phone.store.change(id, { evidenceNote: original });
    expect(phone.draft(id).sync).not.toBe("saved");
    expect(phone.storage.unsynced.get(id)?.content.evidenceNote).toBe(original);
    await phone.store.close();
    await openDevice(server, phone.storage);
    await settle();
    await laptop.refresh();
    expect(laptop.draft(id).content.evidenceNote).toBe(original);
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
    phone.store.change(id, { rosterStudentId: "student_jeff" });
    await settle();

    await expect(approveOn(laptop, id)).resolves.toMatchObject({
      success: false,
      error: expect.stringContaining("changed on another device"),
    });
    expect(server.state(id).status).toBe("changed");
    expect(laptop.draft(id).content.rosterStudentId).toBe("student_jeff");
    await expect(approveOn(laptop, id)).resolves.toEqual({ success: true });
  });

  it("approves edits that were still waiting to be saved", async () => {
    const { server, laptop, id } = await phoneAndLaptop();
    laptop.store.change(id, { evidenceNote: "Final wording." });
    await expect(approveOn(laptop, id)).resolves.toEqual({ success: true });
    expect(server.saves).toHaveBeenCalledTimes(1);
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
    laptop.store.change(id, { evidenceNote: "Final wording." });
    await settle(800);
    laptop.network.loseReplies = false;
    await expect(approveOn(laptop, id)).resolves.toEqual({ success: true });
  });

  it("accepts an ending when there were no local corrections", async () => {
    const { laptop, id } = await phoneAndLaptop();
    laptop.network.loseReplies = true;
    const approval = laptop.store.approve(
      id,
      laptop.draft(id).content,
      laptop.approve(id)
    );
    const failed = expect(approval).rejects.toThrow();
    await settle(100);
    await failed;
    expect(laptop.drafts()).toHaveLength(1);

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
    phone.store.change(id, { evidenceNote: "Added on the phone." });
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
    phone.store.change(id, { evidenceNote: "Newer wording." });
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
    phone.store.change(id, { evidenceNote: "Edited in the last minute." });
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
      phone.store.change(id, { evidenceNote });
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
    laptop.change(id, { evidenceNote: "Laptop version." });
    phone.store.change(id, { evidenceNote: "Phone version." });
    phone.store.saveBeforeHiding();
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
    laptop.store.attachPhoto(id, retake);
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
    laptop.store.removePhoto(id);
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
    laptop.store.removePhoto(id);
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
    phone.store.attachPhoto(id, photo);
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
    laptop.store.change(id, { evidenceNote: "Typed just before leaving." });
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
    laptop.store.change(id, { evidenceNote: "Typed offline." });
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
