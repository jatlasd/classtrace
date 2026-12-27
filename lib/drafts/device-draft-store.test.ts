import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearDeviceDrafts,
  createDeviceDraftStore,
  type UnsyncedDraft,
} from "@/lib/drafts/device-draft-store";
import { createDraftContent } from "@/lib/drafts/draft-content";
import { deriveDraftKey } from "@/lib/drafts/draft-code";
import type { PhotoDraft } from "@/lib/evidence/normalize-evidence-photo";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

type Row = Record<string, unknown> & { key: string };
type FakeDatabase = { version: number; stores: Map<string, Map<string, Row>> };

/** Only what the store uses: keyed records, one expiry index and upgrades. */
function installBrowserStorage() {
  const databases = new Map<string, FakeDatabase>();
  const locks = new Set<string>();
  const state = { databases, locks, isWritable: true };

  function respond<Value>(value: Value, onSettled?: () => void) {
    const request = {
      result: value,
      error: null,
      onsuccess: null as (() => void) | null,
      onerror: null as (() => void) | null,
    };
    setTimeout(() => {
      request.onsuccess?.();
      onSettled?.();
    });
    return request;
  }

  function connect(database: FakeDatabase) {
    return {
      get objectStoreNames() {
        return [...database.stores.keys()];
      },
      deleteObjectStore: (name: string) => database.stores.delete(name),
      createObjectStore: (name: string) => {
        database.stores.set(name, new Map());
        return { createIndex: () => undefined };
      },
      close: () => undefined,
      transaction: (name: string, mode: string) => {
        const rows = database.stores.get(name)!;
        let pending = 0;
        const transaction = {
          error: null as Error | null,
          oncomplete: null as (() => void) | null,
          onerror: null as (() => void) | null,
          onabort: null as (() => void) | null,
          objectStore: () => store,
        };
        const finishIfIdle = () =>
          setTimeout(() => {
            if (pending === 0) transaction.oncomplete?.();
          });
        function run<Value>(value: Value) {
          pending += 1;
          return respond(value, () => {
            pending -= 1;
            finishIfIdle();
          });
        }
        const store = {
          get: (key: string) => run(rows.get(key)),
          getAll: () => run([...rows.values()]),
          getAllKeys: () => run([...rows.keys()]),
          count: () => run(rows.size),
          put: (row: Row) => {
            if (!state.isWritable) throw new Error("Quota exceeded.");
            rows.set(row.key, row);
            return run(row.key);
          },
          delete: (key: string) => run(rows.delete(key)),
          clear: () => run(rows.clear()),
          index: () => ({
            getAllKeys: (range: { upper: number }) =>
              run(
                [...rows.values()]
                  .filter((row) => (row.expiresAt as number) <= range.upper)
                  .map((row) => row.key)
              ),
          }),
        };
        if (mode === "readwrite") finishIfIdle();
        return transaction;
      },
    };
  }

  vi.stubGlobal("IDBKeyRange", { upperBound: (upper: number) => ({ upper }) });
  vi.stubGlobal("indexedDB", {
    open: (name: string, version: number) => {
      const database = databases.get(name) ?? { version: 0, stores: new Map() };
      databases.set(name, database);
      const request = {
        result: connect(database),
        error: null,
        onupgradeneeded: null as (() => void) | null,
        onsuccess: null as (() => void) | null,
        onerror: null as (() => void) | null,
      };
      setTimeout(() => {
        if (database.version < version) {
          database.version = version;
          request.onupgradeneeded?.();
        }
        request.onsuccess?.();
      });
      return request;
    },
    deleteDatabase: (name: string) => respond(databases.delete(name)),
  });
  vi.stubGlobal("navigator", {
    locks: {
      query: async () => ({ held: [...locks].map((name) => ({ name })) }),
      request: async (
        name: string,
        ...rest: [() => Promise<unknown>] | [object, () => Promise<unknown>]
      ) => {
        locks.add(name);
        try {
          return await (rest.at(-1) as () => Promise<unknown>)();
        } finally {
          locks.delete(name);
        }
      },
    },
  });

  return {
    ...state,
    refuseWrites: () => {
      state.isWritable = false;
    },
    rows: (store: string) => [
      ...(databases.get("classtrace-photo-drafts")?.stores.get(store)?.values() ??
        []),
    ],
    /** A closed page's locks are released by the browser. */
    closePages: () => locks.clear(),
  };
}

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
    const held = { code, key, isFromAnotherDevice: false };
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

  it("lets the first tab's code win unless the teacher replaces it", async () => {
    const [first, second] = await Promise.all(
      ["7K3M9QXT2B4HWZ0R", "7K3M9QXT2B4HWZ0S"].map(async (code) => ({
        code,
        key: await deriveDraftKey(code, "workspace_1"),
        isFromAnotherDevice: false,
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
});
