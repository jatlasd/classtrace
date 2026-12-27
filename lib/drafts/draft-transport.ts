import {
  DRAFT_WORKSPACE_HEADER,
  type DiscardDraftRequest,
  type DraftMoved,
  type ReplaceDraftKeyRequest,
  type SealedListing,
  type SealedSaveRequest,
  type SealedSaveResult,
  type SealedVersion,
} from "@/lib/drafts/draft-sync";
import { routes } from "@/lib/routes";

/**
 * The only network calls that carry unapproved work. Every request here takes
 * sealed values, which only `sealed-draft.ts` can make.
 */

const REQUEST_TIMEOUT_MS = 15_000;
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
};

/** `refused` cannot succeed by retrying. `other_account` needs a page reload. */
export class DraftTransportError extends Error {
  constructor(readonly kind: "unreachable" | "refused" | "other_account") {
    super("Draft sync failed.");
  }
}

export function createDraftTransport(workspaceId: string): DraftTransport {
  async function send<Result>(
    method: "GET" | "PUT" | "POST" | "DELETE",
    request?: object,
    keepalive = false
  ): Promise<Result> {
    const body = request && JSON.stringify(request);
    let response: Response;
    try {
      response = await fetch(routes.drafts, {
        method,
        headers: {
          [DRAFT_WORKSPACE_HEADER]: workspaceId,
          ...(body ? { "Content-Type": "application/json" } : undefined),
        },
        body,
        cache: "no-store",
        keepalive: keepalive && (body?.length ?? 0) < KEEPALIVE_LIMIT,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (response.ok) return (await response.json()) as Result;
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

  return {
    list: () => send("GET"),
    save: (request, options) => send("PUT", request, options?.keepalive),
    discard: (request) => send("DELETE", request),
    replaceKey: (request) => send("POST", request),
  };
}
