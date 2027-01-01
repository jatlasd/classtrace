import type { DraftCodeProgress, HeldDraftCode } from "@/lib/drafts/draft-code";
import {
  canReadDraftFormat,
  DRAFT_FORMAT,
  parseDraftContent,
  type DraftContent,
} from "@/lib/drafts/draft-content";
import type {
  DraftPhotoType,
  PhotoDraft,
} from "@/lib/evidence/normalize-evidence-photo";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

/** The server's version that a page's work starts from. Zero is not confirmed. */
export type DraftBase = {
  revision: number;
  writeId: string;
  content: DraftContent;
};

/** Draft work only this device has, kept so closing the page is safe. */
export type UnsyncedDraft = {
  id: string;
  capturedAt: number;
  expiresAt: number;
  content: DraftContent;
  base: DraftBase;
  /** Saves that were sent without an answer. */
  writeIds: string[];
  discarding: boolean;
  /** A conflict copy still needs the photo sealed for this draft. */
  photoSource?: string;
  /** Changes the teacher has not saved. Only this device ever holds them. */
  edit?: { base: DraftContent; content: DraftContent };
};

export type DeviceDraftStore = {
  /** The draft code this browser was given or made, until sign-out. */
  loadCode(): Promise<HeldDraftCode | null>;
  /**
   * Resolves to the code this browser now keeps, or null if it kept none.
   * Without `replace`, a code that another tab stored first wins.
   */
  saveCode(
    held: HeldDraftCode,
    options: { replace: boolean }
  ): Promise<HeldDraftCode | null>;
  /** Changes only this, and only while the browser still keeps that code. */
  noteCodeProgress(keyId: string, progress: DraftCodeProgress): Promise<void>;
  /** Work left by pages that have closed, newest first. This page now holds it. */
  claim(): Promise<UnsyncedDraft[]>;
  readonly recoveryIncomplete?: boolean;
  /** Each resolves to whether this browser actually kept the change. */
  put(draft: UnsyncedDraft): Promise<boolean>;
  remove(draftId: string): Promise<boolean>;
  loadPhoto(draftId: string, photoId: string): Promise<PhotoDraft | null>;
  savePhoto(
    draft: { draftId: string; photoId: string; expiresAt: number },
    photo: PhotoDraft
  ): Promise<boolean>;
  removePhoto(draftId: string, photoId: string): Promise<void>;
  /** Drops expired work and the photos of drafts that ended on any device. */
  sweep(endedDraftIds: string[]): Promise<void>;
  /** Stops storing anything, once a write already under way has finished. */
  close(): Promise<void>;
};

// The name predates cross-device drafts. Keeping it lets the first step below
// remove the photos that version 1 stored.
const DATABASE_NAME = "classtrace-photo-drafts";
const DATABASE_VERSION = 2;
const KEYS = "keys";
const UNSYNCED = "unsynced";
const PHOTOS = "draft-photos";
const STORES = [KEYS, UNSYNCED, PHOTOS] as const;
const EXPIRY = "expiresAt";

/** Some browsers leave a request to open storage unanswered. */
const OPEN_TIMEOUT_MS = 4_000;
const CLAIM_TIMEOUT_MS = 4_000;

const PAGE_LOCK_PREFIX = "classtrace-drafts:page:";
const CLAIM_LOCK = "classtrace-drafts:claim";

type Sealed = { iv: Uint8Array; ciphertext: ArrayBuffer };

type StoredCode = Sealed &
  DraftCodeProgress & {
    key: string;
    keyId: string;
    cryptoKey: CryptoKey;
  };

type StoredDraft = Sealed & {
  key: string;
  workspaceId: string;
  draftId: string;
  /** The page that holds this work. */
  pageId: string;
  expiresAt: number;
  updatedAt: number;
};

type StoredPhoto = Sealed & {
  key: string;
  expiresAt: number;
  contentType: DraftPhotoType;
  width: number;
  height: number;
};

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    const timer = setTimeout(
      () => reject(new Error("Browser storage did not open.")),
      OPEN_TIMEOUT_MS
    );
    // Unsynced work and the draft code may exist nowhere else, so a later
    // version adds its own step here and leaves theirs in place.
    request.onupgradeneeded = ({ oldVersion }) => {
      const database = request.result;
      if (oldVersion < 2) {
        for (const name of [...database.objectStoreNames]) {
          database.deleteObjectStore(name);
        }
        for (const name of STORES) {
          const store = database.createObjectStore(name, { keyPath: "key" });
          if (name !== KEYS) store.createIndex(EXPIRY, EXPIRY);
        }
      }
    };
    request.onsuccess = () => {
      clearTimeout(timer);
      resolve(request.result);
    };
    request.onerror = () => {
      clearTimeout(timer);
      reject(request.error);
    };
  });
}

function result<Value>(request: IDBRequest<Value>): Promise<Value> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<Value>(
  name: (typeof STORES)[number],
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => Promise<Value>
): Promise<Value> {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(name, mode);
    const completed = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
    const [value] = await Promise.all([
      operation(transaction.objectStore(name)),
      completed,
    ]);
    return value;
  } finally {
    database.close();
  }
}

/**
 * The key cannot be exported from the browser, and signing out deletes it, so
 * anything that outlives a sign-out is unreadable.
 */
async function deviceKey(workspaceId: string, create: boolean) {
  type StoredKey = { key: string; cryptoKey: CryptoKey };
  const read = () =>
    withStore(KEYS, "readonly", (store) =>
      result<StoredKey | undefined>(store.get(workspaceId))
    );
  const existing = await read();
  if (existing || !create) return existing?.cryptoKey ?? null;

  const cryptoKey = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
  // Another tab may have added one meanwhile. The first key stored is kept.
  return withStore(KEYS, "readwrite", async (store) => {
    const winner = await result<StoredKey | undefined>(store.get(workspaceId));
    if (winner) return winner.cryptoKey;
    await result(store.put({ key: workspaceId, cryptoKey }));
    return cryptoKey;
  });
}

async function seal(
  cryptoKey: CryptoKey,
  recordKey: string,
  bytes: BufferSource
): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(recordKey) },
    cryptoKey,
    bytes
  );
  return { iv, ciphertext };
}

function unseal(
  cryptoKey: CryptoKey,
  { key, iv, ciphertext }: Sealed & { key: string }
): Promise<ArrayBuffer> {
  return crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: iv as BufferSource,
      additionalData: encoder.encode(key),
    },
    cryptoKey,
    ciphertext
  );
}

/** An unreadable edit is dropped, so it never costs the teacher the draft. */
function readEdit(edit: UnsyncedDraft["edit"]): UnsyncedDraft["edit"] {
  const base = parseDraftContent(edit?.base);
  const content = parseDraftContent(edit?.content);
  return base && content ? { base, content } : undefined;
}

function readUnsynced(bytes: ArrayBuffer): UnsyncedDraft | null {
  const { format, ...draft } = JSON.parse(
    decoder.decode(bytes)
  ) as UnsyncedDraft & { format?: number };
  if (!canReadDraftFormat(format)) return null;
  const content = parseDraftContent(draft.content);
  const baseContent = parseDraftContent(draft.base.content);
  return (
    content &&
    baseContent && {
      ...draft,
      content,
      base: { ...draft.base, content: baseContent },
      edit: readEdit(draft.edit),
    }
  );
}

export function createDeviceDraftStore(workspaceId: string): DeviceDraftStore {
  const pageId = crypto.randomUUID();
  const waiting = new Map<string, UnsyncedDraft | null>();
  const savingPhotos = new Map<string, Promise<boolean>>();
  let writing: Promise<boolean> | null = null;
  let recoveryIncomplete = false;
  let isPageLocked = false;
  let isClosed = false;

  function draftKey(draftId: string): string {
    return `${workspaceId}/${pageId}/${draftId}`;
  }

  function photoKey(draftId: string, photoId: string): string {
    return `${workspaceId}/${draftId}/${photoId}`;
  }

  // Photo bytes are shared by tabs, while recovery records belong to a page.
  // A tab approving or deleting its version must leave other edits recoverable.
  async function otherPendingDrafts(): Promise<Set<string>> {
    const keys = await withStore(UNSYNCED, "readonly", (store) =>
      result(store.getAllKeys())
    );
    const pending = new Set<string>();
    for (const key of keys) {
      const [workspace, page, id] = String(key).split("/");
      if (workspace === workspaceId && page !== pageId) pending.add(id);
    }
    return pending;
  }

  const codeKey = `${workspaceId}/draft-code`;

  async function openCode(stored: StoredCode): Promise<HeldDraftCode | null> {
    const cryptoKey = await deviceKey(workspaceId, false);
    if (!cryptoKey) return null;
    return {
      code: decoder.decode(await unseal(cryptoKey, stored)),
      key: { id: stored.keyId, cryptoKey: stored.cryptoKey },
      isNew: stored.isNew,
      isReminderDismissed: stored.isReminderDismissed,
    };
  }

  /** Held until the page closes, which is how other pages know it is open. */
  function lockPage(): Promise<void> {
    if (isPageLocked || !navigator.locks) return Promise.resolve();
    isPageLocked = true;
    return new Promise((resolve) => {
      navigator.locks
        .request(`${PAGE_LOCK_PREFIX}${pageId}`, () => {
          resolve();
          return new Promise<never>(() => undefined);
        })
        .catch(() => resolve());
    });
  }

  async function openPageIds(): Promise<Set<string>> {
    const { held = [] } = await navigator.locks.query();
    return new Set(
      held.map(({ name = "" }) => name.slice(PAGE_LOCK_PREFIX.length))
    );
  }

  async function writeBatch(
    batch: [draftId: string, draft: UnsyncedDraft | null][]
  ): Promise<boolean> {
    try {
      const hasContent = batch.some(([, draft]) => draft);
      const cryptoKey = hasContent ? await deviceKey(workspaceId, true) : null;
      const updatedAt = Date.now();
      const records = await Promise.all(
        batch.map(async ([draftId, draft]) => {
          const key = draftKey(draftId);
          if (!draft || !cryptoKey) return { key, record: null };
          const sealed = await seal(
            cryptoKey,
            key,
            encoder.encode(JSON.stringify({ format: DRAFT_FORMAT, ...draft }))
          );
          const { expiresAt } = draft;
          return {
            key,
            record: {
              ...sealed,
              key,
              workspaceId,
              draftId,
              pageId,
              expiresAt,
              updatedAt,
            } satisfies StoredDraft,
          };
        })
      );
      if (isClosed) return false;
      await withStore(UNSYNCED, "readwrite", (store) =>
        Promise.all(
          records.map(({ key, record }) =>
            record ? result(store.put(record)) : result(store.delete(key))
          )
        )
      );
      return true;
    } catch {
      return false;
    }
  }

  /** Writes the latest version of each draft, however fast the teacher types. */
  async function writeWaiting(): Promise<boolean> {
    let isKept = true;
    // One that fails must not stop finished work from being removed after it.
    while (waiting.size > 0) {
      const batch = [...waiting];
      waiting.clear();
      isKept = (await writeBatch(batch)) && isKept;
    }
    return isKept;
  }

  function write(draftId: string, draft: UnsyncedDraft | null): Promise<boolean> {
    if (isClosed) return Promise.resolve(false);
    waiting.set(draftId, draft);
    writing ??= writeWaiting().finally(() => {
      writing = null;
    });
    return writing;
  }

  async function writePhoto(
    key: string,
    expiresAt: number,
    photo: PhotoDraft
  ): Promise<boolean> {
    try {
      const cryptoKey = await deviceKey(workspaceId, true);
      if (!cryptoKey) return false;
      const sealed = await seal(cryptoKey, key, await photo.blob.arrayBuffer());
      const { contentType, width, height } = photo;
      const record: StoredPhoto = {
        ...sealed,
        key,
        expiresAt,
        contentType,
        width,
        height,
      };
      if (isClosed) return false;
      return await withStore(PHOTOS, "readwrite", async (store) => {
        const photoCount = await result(store.count());
        if (photoCount >= INPUT_LIMITS.localEvidencePhotos) return false;
        await result(store.put(record));
        return true;
      });
    } catch {
      return false;
    }
  }

  async function claimClosedPages(): Promise<UnsyncedDraft[]> {
    const openPages = navigator.locks ? await openPageIds() : new Set<string>();
    const now = Date.now();
    const stored = await withStore(UNSYNCED, "readonly", (store) =>
      result<StoredDraft[]>(store.getAll())
    );
    const left = stored
      .filter(
        (record) =>
          record.workspaceId === workspaceId &&
          record.pageId !== pageId &&
          !openPages.has(record.pageId) &&
          record.expiresAt > now
      )
      .sort((first, second) => second.updatedAt - first.updatedAt);
    if (left.length === 0) return [];

    const cryptoKey = await deviceKey(workspaceId, false);
    const claimed: UnsyncedDraft[] = [];
    for (const record of left) {
      const draft = cryptoKey
        ? await unseal(cryptoKey, record).then(readUnsynced).catch(() => null)
        : null;
      // Written under this page before the old copy goes, so it is never lost.
      if (!draft || !(await write(draft.id, draft))) {
        recoveryIncomplete = true;
        continue;
      }
      claimed.push(draft);
      await withStore(UNSYNCED, "readwrite", (store) =>
        result(store.delete(record.key))
      ).catch(() => undefined);
    }
    return claimed;
  }

  return {
    async loadCode() {
      try {
        const stored = await withStore(KEYS, "readonly", (store) =>
          result<StoredCode | undefined>(store.get(codeKey))
        );
        return stored ? await openCode(stored) : null;
      } catch {
        return null;
      }
    },

    async saveCode({ code, key, isNew }, { replace }) {
      try {
        const cryptoKey = await deviceKey(workspaceId, true);
        if (!cryptoKey || isClosed) return null;
        const record: StoredCode = {
          ...(await seal(cryptoKey, codeKey, encoder.encode(code))),
          key: codeKey,
          keyId: key.id,
          cryptoKey: key.cryptoKey,
          isNew,
        };
        const kept = await withStore(KEYS, "readwrite", async (store) => {
          const first = await result<StoredCode | undefined>(store.get(codeKey));
          if (isClosed) throw new Error("Draft session closed.");
          if (first && !replace) return first;
          await result(store.put(record));
          return record;
        });
        return await openCode(kept);
      } catch {
        return null;
      }
    },

    async noteCodeProgress(keyId, progress) {
      try {
        await withStore(KEYS, "readwrite", async (store) => {
          const stored = await result<StoredCode | undefined>(store.get(codeKey));
          if (isClosed || stored?.keyId !== keyId) return;
          await result(store.put({ ...stored, ...progress }));
        });
      } catch {
        // The reminder and the stronger warning come back, which loses nothing.
      }
    },

    get recoveryIncomplete() {
      return recoveryIncomplete;
    },

    async claim() {
      recoveryIncomplete = false;
      try {
        await lockPage();
        // One page at a time, so two tabs reopening together do not share work.
        // A suspended tab can hold the lock, so this gives up and asks again
        // the next time drafts refresh.
        return navigator.locks
          ? await navigator.locks.request(
              CLAIM_LOCK,
              { signal: AbortSignal.timeout(CLAIM_TIMEOUT_MS) },
              claimClosedPages
            )
          : await claimClosedPages();
      } catch {
        recoveryIncomplete = true;
        return [];
      }
    },

    put: (draft) => write(draft.id, draft),

    remove: (draftId) => write(draftId, null),

    async loadPhoto(draftId, photoId) {
      try {
        const key = photoKey(draftId, photoId);
        const [cryptoKey, record] = await Promise.all([
          deviceKey(workspaceId, false),
          withStore(PHOTOS, "readonly", (store) =>
            result<StoredPhoto | undefined>(store.get(key))
          ),
        ]);
        if (!cryptoKey || !record || record.expiresAt <= Date.now()) return null;

        const { contentType, width, height } = record;
        const bytes = await unseal(cryptoKey, record);
        return {
          blob: new Blob([bytes], { type: contentType }),
          contentType,
          byteSize: bytes.byteLength,
          width,
          height,
        };
      } catch {
        return null;
      }
    },

    savePhoto({ draftId, photoId, expiresAt }, photo) {
      const key = photoKey(draftId, photoId);
      const saving = writePhoto(key, expiresAt, photo).finally(() => {
        if (savingPhotos.get(key) === saving) savingPhotos.delete(key);
      });
      savingPhotos.set(key, saving);
      return saving;
    },

    async removePhoto(draftId, photoId) {
      try {
        const key = photoKey(draftId, photoId);
        // Sealing takes longer than deleting, and would put the photo back.
        await savingPhotos.get(key);
        if ((await otherPendingDrafts()).has(draftId)) return;
        await withStore(PHOTOS, "readwrite", (store) =>
          result(store.delete(key))
        );
      } catch {
        // The next sweep or the draft's expiry removes it.
      }
    },

    async sweep(endedDraftIds) {
      const expired = IDBKeyRange.upperBound(Date.now());
      try {
        const protectedIds = endedDraftIds.length ? await otherPendingDrafts() : new Set<string>();
        const endedPrefixes = endedDraftIds
          .filter((id) => !protectedIds.has(id))
          .map((id) => photoKey(id, ""));
        for (const name of [UNSYNCED, PHOTOS] as const) {
          await withStore(name, "readwrite", async (store) => {
            const gone = await result(store.index(EXPIRY).getAllKeys(expired));
            if (name === PHOTOS) {
              const keys = await result(store.getAllKeys());
              gone.push(
                ...keys.filter((key) =>
                  endedPrefixes.some((prefix) => String(key).startsWith(prefix))
                )
              );
            }
            await Promise.all(gone.map((key) => result(store.delete(key))));
          });
        }
      } catch {
        // Stale work is swept again the next time drafts load.
      }
    },

    async close() {
      isClosed = true;
      waiting.clear();
      await writing;
    },
  };
}

/** Signing out leaves nothing readable on a shared device. */
export async function clearDeviceDrafts(): Promise<void> {
  try {
    await withStore(KEYS, "readwrite", (store) => result(store.clear()));
  } catch {
    // Deleting the database below removes the key as well.
  }
  if (typeof indexedDB === "undefined") return;
  await new Promise<void>((resolve, reject) => {
    try {
      const request = indexedDB.deleteDatabase(DATABASE_NAME);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(new Error("Could not clear draft storage."));
      request.onblocked = () => reject(new Error("Draft storage is still open."));
    } catch (error) {
      reject(error);
    }
  });
}
