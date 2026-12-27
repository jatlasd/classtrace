import type {
  DiscardDraftRequest,
  DraftListing,
  DraftMoved,
  SaveDraftRequest,
  SaveDraftResult,
} from "@/lib/drafts/draft-content";
import { routes } from "@/lib/routes";

/** Which workspace the page was opened for. The server checks it, never trusts it. */
export const DRAFT_WORKSPACE_HEADER = "x-classtrace-workspace";

const REQUEST_TIMEOUT_MS = 15_000;

export type DraftTransport = {
  list(): Promise<DraftListing>;
  /** `keepalive` lets the request finish after the page is hidden or closed. */
  save(
    request: SaveDraftRequest,
    options?: { keepalive?: boolean }
  ): Promise<SaveDraftResult>;
  discard(request: DiscardDraftRequest): Promise<DraftMoved>;
};

/** `refused` cannot succeed by retrying. `other_account` needs a page reload. */
export class DraftTransportError extends Error {
  constructor(readonly kind: "unreachable" | "refused" | "other_account") {
    super("Draft sync failed.");
  }
}

export function createDraftTransport(workspaceId: string): DraftTransport {
  async function send<Result>(
    method: "GET" | "PUT" | "DELETE",
    body?: object,
    keepalive = false
  ): Promise<Result> {
    let response: Response;
    try {
      response = await fetch(routes.drafts, {
        method,
        headers: {
          [DRAFT_WORKSPACE_HEADER]: workspaceId,
          ...(body ? { "Content-Type": "application/json" } : undefined),
        },
        body: body && JSON.stringify(body),
        cache: "no-store",
        keepalive,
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
  };
}
