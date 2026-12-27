import { vi } from "vitest";
import type {
  DeviceDraftStore,
  UnsyncedDraft,
} from "@/lib/drafts/device-draft-store";
import {
  DRAFT_LIFETIME_MS,
  type DraftEnding,
  type DraftMoved,
  type DraftVersion,
} from "@/lib/drafts/draft-content";
import {
  DraftTransportError,
  type DraftTransport,
} from "@/lib/drafts/draft-transport";
import type { PhotoDraft } from "@/lib/evidence/normalize-evidence-photo";

/** Follows the same revision rules as the database, for several devices. */
export function createDraftServer({ latencyMs = 20 } = {}) {
  type Row = DraftVersion | { id: string; revision: number; as: DraftEnding };
  const rows = new Map<string, Row>();

  function state(id: string): DraftMoved {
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
    rows.set(id, { id, revision: revision + 1, as });
    return true;
  }

  const saves = vi.fn();

  function connect() {
    const network = { online: true, loseReplies: false };

    async function reach<Result>(run: () => Result): Promise<Result> {
      await new Promise((resolve) => setTimeout(resolve, latencyMs));
      if (!network.online) throw new DraftTransportError("unreachable");
      const result = structuredClone(run());
      if (network.loseReplies) throw new DraftTransportError("unreachable");
      return result;
    }

    const transport: DraftTransport = {
      list: () =>
        reach(() => ({
          drafts: [...rows.values()].filter((row) => !("as" in row)),
          ended: [...rows.values()].filter((row) => "as" in row),
        })) as ReturnType<DraftTransport["list"]>,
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
      return (revision: number) =>
        reach(() =>
          end(id, revision, "approved")
            ? { success: true }
            : { success: false, error: "Not current", draft: state(id) }
        );
    }

    return { transport, network, approve };
  }

  return { rows, state, saves, connect };
}

/** One browser's storage, which outlives the page that uses it. */
export function createBrowserStorage() {
  const unsynced = new Map<string, UnsyncedDraft>();
  const photos = new Map<string, PhotoDraft>();
  const settings = { works: true };
  let openPages = 0;

  /** Opening a page here stands for reopening it, so the last one is gone. */
  function openPage(): DeviceDraftStore {
    const page = ++openPages;
    let left = [...unsynced.values()];
    return {
      claim: async () => left.splice(0),
      put: async (draft) => {
        if (page !== openPages) return true;
        if (settings.works) unsynced.set(draft.id, structuredClone(draft));
        return settings.works;
      },
      remove: async (id) => {
        if (page === openPages) unsynced.delete(id);
        return true;
      },
      loadPhoto: async (id, photoId) => photos.get(`${id}/${photoId}`) ?? null,
      savePhoto: async ({ draftId, photoId }, saved) => {
        if (settings.works) photos.set(`${draftId}/${photoId}`, saved);
        return settings.works;
      },
      removePhoto: async (id, photoId) => void photos.delete(`${id}/${photoId}`),
      sweep: async () => undefined,
      close: async () => {
        left = [];
      },
    };
  }

  return { unsynced, photos, settings, openPage };
}
