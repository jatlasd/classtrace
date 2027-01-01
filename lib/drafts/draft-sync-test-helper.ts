import { vi } from "vitest";
import type {
  DeviceDraftStore,
  UnsyncedDraft,
} from "@/lib/drafts/device-draft-store";
import type { ApprovedVersion } from "@/lib/drafts/draft-store";
import {
  DRAFT_LIFETIME_MS,
  type DraftEnding,
  type DraftMoved,
  type SealedVersion,
} from "@/lib/drafts/draft-sync";
import { DraftTransportError } from "@/lib/drafts/draft-transport";
import type {
  DraftVault,
  OpenedListing,
  OpenedVersion,
} from "@/lib/drafts/draft-vault";
import type { PhotoDraft } from "@/lib/evidence/normalize-evidence-photo";

/**
 * Follows the same revision rules as the database, for several devices. It
 * stands in for the vault and the server together, so its drafts are readable.
 * `draft-vault.test.ts` covers what actually crosses the network.
 */
export function createDraftServer({ latencyMs = 20 } = {}) {
  type Row = OpenedVersion | { id: string; revision: number; as: DraftEnding };
  const rows = new Map<string, Row>();
  const photos = new Map<string, PhotoDraft>();
  const limits = { photos: 100 };

  function state(id: string): DraftMoved<OpenedVersion> {
    const row = rows.get(id);
    if (!row) return { status: "ended", as: "expired" };
    return "as" in row
      ? { status: "ended", as: row.as }
      : { status: "changed", draft: row };
  }

  function end(id: string, revision: number, as: DraftEnding): boolean {
    const row = rows.get(id);
    if (row ? "as" in row || row.revision !== revision : revision !== 0) {
      return false;
    }
    keepPhotoOf(id, null);
    rows.set(id, { id, revision: revision + 1, as });
    return true;
  }

  /** The database erases a photo as soon as its draft ends or names another. */
  function keepPhotoOf(id: string, photoId: string | null): void {
    const row = rows.get(id);
    if (!row || "as" in row || row.content.photoId === photoId) return;
    if (row.content.photoId) photos.delete(row.content.photoId);
  }

  const saves = vi.fn();
  const savedPhotos = vi.fn();

  function connect() {
    const network = { online: true, loseReplies: false };
    const held = {
      code: "7K3M9QXT2B4HWZ0R",
      key: { id: "key_1", cryptoKey: {} as CryptoKey },
    };
    /** Set `connection` to "needed" for a browser without the code. */
    const access = {
      connection: "connected" as DraftVault["connection"],
      held: held as DraftVault["held"],
    };

    async function reach<Result>(run: () => Result): Promise<Result> {
      await new Promise((resolve) => setTimeout(resolve, latencyMs));
      if (!network.online) throw new DraftTransportError("unreachable");
      const result = structuredClone(run());
      if (network.loseReplies) throw new DraftTransportError("unreachable");
      return result;
    }

    const vault: DraftVault = {
      get connection() {
        return access.connection;
      },
      get held() {
        return access.held;
      },
      loadCode: async () => undefined,
      list: () =>
        reach((): OpenedListing => {
          const open = [...rows.values()].filter(
            (row): row is OpenedVersion => !("as" in row)
          );
          const canOpen = access.connection === "connected";
          return {
            drafts: canOpen ? open : [],
            ended: [...rows.values()].filter((row) => "as" in row),
            photoIds: [...photos.keys()],
            locked: canOpen ? 0 : open.length,
          };
        }),
      savePhoto: ({ draftId, photoId }, photo) =>
        reach(() => {
          savedPhotos(photoId);
          const row = rows.get(draftId);
          if (!row || "as" in row || row.content.photoId !== photoId) {
            return { status: "not_wanted" as const };
          }
          if (photos.size >= limits.photos) {
            return { status: "rejected" as const, error: "Too many photos." };
          }
          photos.set(photoId, photo);
          return { status: "saved" as const };
        }),
      loadPhoto: ({ photoId }) => reach(() => photos.get(photoId) ?? null),
      open: async (version) => version as unknown as OpenedVersion,
      connect: async (typed) => {
        if (typed.replaceAll("-", "") !== held.code) return "wrong";
        access.connection = "connected";
        access.held = { ...held };
        return "connected";
      },
      markCodeShown: () => {
        if (access.held) access.held = { ...access.held, isNew: false };
      },
      dismissCodeReminder: () => {
        if (access.held) access.held = { ...access.held, isReminderDismissed: true };
      },
      isServerReachable: async () => network.online,
      startOver: ({ deleteDrafts }) =>
        reach(() => {
          const isWaiting = [...rows.values()].some((row) => !("as" in row));
          if (isWaiting && !deleteDrafts) return "drafts_waiting" as const;
          for (const [id, { revision }] of rows) end(id, revision, "discarded");
          access.connection = "connected";
          access.held = held;
          return "started" as const;
        }),
      save: (request) =>
        reach(() => {
          saves(request);
          const { id, revision, writeId, content, ageMs } = request;
          const row = rows.get(id);
          const isCurrent = row
            ? !("as" in row) && row.revision === revision
            : revision === 0;
          if (!isCurrent) return state(id);
          const capturedAt = Date.now() - ageMs;
          const expiresAt = capturedAt + DRAFT_LIFETIME_MS;
          const next = { id, writeId, content, capturedAt, expiresAt };
          keepPhotoOf(id, content.photoId);
          rows.set(id, { ...next, revision: revision + 1 });
          return { status: "saved" as const, revision: revision + 1, expiresAt };
        }),
      discard: ({ id, revision }) =>
        reach(() =>
          end(id, revision, "discarded")
            ? { status: "ended" as const, as: "discarded" as const }
            : state(id)
        ),
    };

    function approve(id: string) {
      return ({ draftRevision }: Pick<ApprovedVersion, "draftRevision">) =>
        reach(() =>
          end(id, draftRevision, "approved")
            ? { success: true as const }
            : {
                success: false as const,
                error: "Not current",
                draft: state(id) as DraftMoved<unknown> as DraftMoved<SealedVersion>,
              }
        );
    }

    return { vault, openVault: () => vault, access, network, approve };
  }

  return { rows, photos, limits, state, saves, savedPhotos, connect };
}

/** One browser's storage, which outlives the page that uses it. */
export function createBrowserStorage() {
  const unsynced = new Map<string, UnsyncedDraft>();
  const photos = new Map<string, PhotoDraft>();
  const settings = {
    works: true,
    /** How long a write takes to answer. With Infinity, it never does. */
    writeMs: 0,
  };
  const writing = new Map<string, Promise<unknown>>();
  let openPages = 0;

  /** Opening a page here stands for reopening it, so the last one is gone. */
  function openPage(): DeviceDraftStore {
    const page = ++openPages;
    let left = [...unsynced.values()];

    /** Takes its turn after an earlier write of the same record, as the real one does. */
    async function write<Result>(
      key: string,
      run: () => Result,
      ms = settings.writeMs
    ): Promise<Result> {
      const earlier = writing.get(key);
      if (!earlier && ms === 0) return run();
      const written = (async () => {
        await earlier;
        if (ms > 0) {
          await new Promise<void>((resolve) => {
            if (ms !== Infinity) setTimeout(resolve, ms);
          });
        }
        // A page that has closed never finishes what it was writing.
        return page === openPages ? run() : new Promise<never>(() => undefined);
      })();
      writing.set(key, written);
      const result = await written;
      if (writing.get(key) === written) writing.delete(key);
      return result;
    }

    writing.clear();
    return {
      loadCode: async () => null,
      saveCode: async (held) => held,
      noteCodeProgress: async () => undefined,
      claim: async () => left.splice(0),
      put: async (draft) => {
        if (page !== openPages) return true;
        const copy = structuredClone(draft);
        return write(draft.id, () => {
          if (settings.works) unsynced.set(draft.id, copy);
          return settings.works;
        });
      },
      remove: async (id) => {
        if (page !== openPages) return true;
        return write(id, () => unsynced.delete(id) || true, 0);
      },
      loadPhoto: async (id, photoId) => photos.get(`${id}/${photoId}`) ?? null,
      savePhoto: ({ draftId, photoId }, saved) =>
        write(`${draftId}/${photoId}`, () => {
          if (settings.works) photos.set(`${draftId}/${photoId}`, saved);
          return settings.works;
        }),
      removePhoto: (id, photoId) =>
        write(`${id}/${photoId}`, () => void photos.delete(`${id}/${photoId}`), 0),
      sweep: async () => undefined,
      close: async () => {
        left = [];
      },
    };
  }

  return { unsynced, photos, settings, openPage };
}
