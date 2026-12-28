import {
  DRAFT_WORKSPACE_HEADER,
  type DiscardDraftRequest,
  type DraftMoved,
  type DraftPhotoReference,
  type ReplaceDraftKeyRequest,
  type SavePhotoResult,
  type SealedListing,
  type SealedSaveRequest,
  type SealedSaveResult,
  type SealedVersion,
} from "@/lib/drafts/draft-sync";
import { isSealedPhoto, type SealedPhoto } from "@/lib/drafts/sealed-form";
import { routes } from "@/lib/routes";

/**
 * The only network calls that carry unapproved work. Every request here takes
 * sealed values, which only `sealed-draft.ts` can make.
 */

const REQUEST_TIMEOUT_MS = 15_000;
/** A school network or a weak phone signal can take a while over a photo. */
const PHOTO_TIMEOUT_MS = 60_000;
/** Signing out waits for this, so it gives up sooner than a save would. */
const REACHABLE_TIMEOUT_MS = 8_000;
/** Browsers refuse a request that outlives its page if it is larger than this. */
const KEEPALIVE_LIMIT = 60_000;

export type DraftTransport = {
  list(): Promise<SealedListing>;
  /** `keepalive` lets the request finish after the page is hidden or closed. */
  save(
    request: SealedSaveRequest,
    options?: { keepalive?: boolean }
  ): Promise<SealedSaveResult>;
  discard(request: DiscardDraftRequest): Promise<DraftMoved<SealedVersion>>;
  replaceKey(
    request: ReplaceDraftKeyRequest
  ): Promise<{ keyId: string | null }>;
  savePhoto(
    reference: DraftPhotoReference,
    photo: SealedPhoto
  ): Promise<SavePhotoResult>;
  /** Null when the server does not have it. */
  loadPhoto(reference: DraftPhotoReference): Promise<SealedPhoto | null>;
  /** Any answer counts, so an expired sign-in is still reachable. */
  isReachable(): Promise<boolean>;
};

/** `refused` cannot succeed by retrying. `other_account` needs a page reload. */
export class DraftTransportError extends Error {
  constructor(readonly kind: "unreachable" | "refused" | "other_account") {
    super("Draft sync failed.");
  }
}

export function createDraftTransport(workspaceId: string): DraftTransport {
  async function send<Result>(
    url: string,
    init: { method: string; body?: string | SealedPhoto; keepalive?: boolean },
    read: (response: Response) => Promise<Result>,
    timeoutMs = REQUEST_TIMEOUT_MS
  ): Promise<Result> {
    let response: Response;
    try {
      response = await fetch(url, {
        ...init,
        headers: {
          [DRAFT_WORKSPACE_HEADER]: workspaceId,
          ...(typeof init.body === "string"
            ? { "Content-Type": "application/json" }
            : init.body
              ? { "Content-Type": "application/octet-stream" }
              : undefined),
        },
        cache: "no-store",
        // An expired sign-in answers with a redirect, which would send the
        // request on to another address.
        redirect: "error",
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.ok || response.status === 404) return await read(response);
    } catch {
      throw new DraftTransportError("unreachable");
    }
    // An expired sign-in recovers on its own, so it is worth another try.
    throw new DraftTransportError(
      response.status === 409
        ? "other_account"
        : response.status === 400
          ? "refused"
          : "unreachable"
    );
  }

  async function readJson<Result>(response: Response): Promise<Result> {
    if (!response.ok) throw new DraftTransportError("unreachable");
    return (await response.json()) as Result;
  }

  function sendJson<Result>(
    method: "GET" | "PUT" | "POST" | "DELETE",
    request?: object,
    keepalive = false
  ): Promise<Result> {
    const body = request && JSON.stringify(request);
    return send<Result>(
      routes.drafts,
      {
        method,
        body,
        keepalive: keepalive && (body?.length ?? 0) < KEEPALIVE_LIMIT,
      },
      readJson
    );
  }

  return {
    list: () => sendJson("GET"),
    save: (request, options) => sendJson("PUT", request, options?.keepalive),
    discard: (request) => sendJson("DELETE", request),
    replaceKey: (request) => sendJson("POST", request),
    savePhoto: ({ draftId, photoId }, photo) =>
      send<SavePhotoResult>(
        routes.draftPhoto(draftId, photoId),
        { method: "PUT", body: photo },
        readJson,
        PHOTO_TIMEOUT_MS
      ),
    loadPhoto: ({ draftId, photoId }) =>
      send(
        routes.draftPhoto(draftId, photoId),
        { method: "GET" },
        async (response) => {
          if (!response.ok) return null;
          const photo = new Uint8Array(await response.arrayBuffer());
          return isSealedPhoto(photo) ? photo : null;
        },
        PHOTO_TIMEOUT_MS
      ),
    async isReachable() {
      try {
        // Without the workspace header, the server answers without reading drafts.
        await fetch(routes.drafts, {
          cache: "no-store",
          redirect: "manual",
          signal: AbortSignal.timeout(REACHABLE_TIMEOUT_MS),
        });
        return true;
      } catch {
        return false;
      }
    },
  };
}
