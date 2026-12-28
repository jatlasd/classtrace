import { vi } from "vitest";
import {
  DRAFT_LIFETIME_MS,
  type DraftEnding,
  type SealedVersion,
} from "@/lib/drafts/draft-sync";
import type { DeviceDraftStore } from "@/lib/drafts/device-draft-store";
import type { HeldDraftCode } from "@/lib/drafts/draft-vault";
import { isSealedDraft, isSealedPhoto } from "@/lib/drafts/sealed-form";
import { routes } from "@/lib/routes";

type Row = SealedVersion & {
  photoId: string | null;
  photo: ArrayBuffer | null;
  endedAs: Exclude<DraftEnding, "expired"> | null };
type Reference = { id: string; revision: number };

/**
 * Answers draft requests with the server's rules and keeps everything it was
 * sent, so a test can show what ClassTrace learns. Install it as `fetch`.
 */
export function createWireServer() {
  const rows = new Map<string, Row>();
  const requests: Request[] = [];
  const state = { keyId: null as string | null, isReachable: true };

  function describe({
    id,
    revision,
    writeId,
    capturedAt,
    expiresAt,
    content,
  }: Row): SealedVersion {
    return { id, revision, writeId, capturedAt, expiresAt, content };
  }

  function current(id: string) {
    const row = rows.get(id);
    if (!row) return { status: "ended", as: "expired" };
    if (row.endedAs) return { status: "ended", as: row.endedAs };
    return { status: "changed", draft: describe(row) };
  }

  function end({ id, revision }: Reference, as: Row["endedAs"]): boolean {
    const row = rows.get(id);
    if (!row || row.endedAs || row.revision !== revision) return false;
    row.endedAs = as;
    row.content = "" as Row["content"];
    row.photoId = null;
    row.photo = null;
    row.revision += 1;
    return true;
  }

  function answer(method: string, body: Record<string, unknown>): unknown {
    const { id, revision } = body as Reference;
    switch (method) {
      case "GET": {
        const all = [...rows.values()];
        return {
          keyId: state.keyId,
          drafts: all.filter((row) => !row.endedAs).map(describe),
          ended: all
            .filter((row) => row.endedAs)
            .map((row) => ({ id: row.id, as: row.endedAs })),
          photoIds: all.filter((row) => row.photo).map((row) => row.photoId),
        };
      }
      case "POST": {
        const isNeeded = [...rows.values()].some((row) => !row.endedAs);
        if (state.keyId === body.from && (body.deleteDrafts || !isNeeded)) {
          for (const row of rows.values()) end(row, "discarded");
          state.keyId = body.to as string;
        }
        return { keyId: state.keyId };
      }
      case "DELETE":
        return end({ id, revision }, "discarded")
          ? { status: "ended", as: "discarded" }
          : current(id);
      default: {
        const { content, keyId, writeId, ageMs, photoId } = body;
        if (!isSealedDraft(content)) return null;
        if (keyId !== state.keyId) {
          return { status: "other_key", keyId: state.keyId };
        }
        const row = rows.get(id);
        if (row ? row.endedAs || row.revision !== revision : revision !== 0) {
          return current(id);
        }
        const capturedAt = row?.capturedAt ?? Date.now() - Number(ageMs);
        const expiresAt = capturedAt + DRAFT_LIFETIME_MS;
        rows.set(id, {
          id,
          revision: revision + 1,
          writeId: String(writeId),
          capturedAt,
          expiresAt,
          content,
          photoId: photoId as string | null,
          photo: row && row.photoId === photoId ? row.photo : null,
          endedAs: null,
        });
        return { status: "saved", revision: revision + 1, expiresAt };
      }
    }
  }

  async function answerPhoto(request: Request): Promise<Response> {
    const query = new URL(request.url).searchParams;
    const row = rows.get(query.get("draftId")!);
    const isCurrent = row?.photoId === query.get("photoId");
    if (request.method === "GET") {
      const photo = isCurrent ? row?.photo : null;
      return new Response(photo, { status: photo ? 200 : 404 });
    }
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (!isSealedPhoto(bytes)) return Response.json(null, { status: 400 });
    if (row && isCurrent) row.photo = bytes.buffer;
    return Response.json({ status: isCurrent ? "saved" : "not_wanted" });
  }

  const fetch = vi.fn(async (url: string, init: RequestInit = {}) => {
    const request = new Request(new URL(url, "https://classtrace.test"), {
      ...init,
      // Its timeout belongs to the page, not to what was sent.
      signal: undefined,
    });
    requests.push(request.clone());
    if (!state.isReachable) throw new TypeError("Failed to fetch");
    if (url.startsWith(`${routes.drafts}/photo?`)) return answerPhoto(request);
    if (url !== routes.drafts) return new Response(null, { status: 404 });
    const text = await request.text();
    const result = answer(request.method, text ? JSON.parse(text) : {});
    return Response.json(result, { status: result ? 200 : 400 });
  });

  return { rows, requests, state, fetch, end };
}

/** Keeps a draft code the way one browser does, shared by all of its tabs. */
export function createCodeStorage() {
  const settings = { works: true };
  let kept: HeldDraftCode | null = null;
  const device = {
    loadCode: async () => kept,
    saveCode: async (held, { replace }) => {
      if (!settings.works) return null;
      if (!kept || replace) kept = held;
      return kept;
    },
    noteCodeProgress: async (keyId, progress) => {
      if (settings.works && kept?.key.id === keyId) kept = { ...kept, ...progress };
    },
  } satisfies Partial<DeviceDraftStore>;
  return { settings, device: device as unknown as DeviceDraftStore };
}
