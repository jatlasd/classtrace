import "server-only";

import {
  CurrentWorkspaceError,
  getCurrentWorkspace,
} from "@/lib/auth/get-current-workspace";
import { DRAFT_WORKSPACE_HEADER } from "@/lib/drafts/draft-sync";
import { captureOperationalError } from "@/lib/monitoring/capture-operational-error";
import {
  isSameOriginRequest,
  PRIVATE_RESPONSE_HEADERS,
} from "@/lib/security/same-origin-request";

type DraftOperation =
  | "draft.list"
  | "draft.save"
  | "draft.discard"
  | "draft.key"
  | "draft.photo-read"
  | "draft.photo-save";

export class InvalidDraftRequestError extends Error {}

function respond(status: number, body: unknown = null): Response {
  return Response.json(body, { status, headers: PRIVATE_RESPONSE_HEADERS });
}

/**
 * Every draft request passes here. Draft sync uses routes because Server
 * Actions from one page run in turn, so a slow draft save would hold up
 * the teacher's approval.
 */
export async function handleDraftRequest(
  request: Request,
  operation: DraftOperation,
  run: (workspaceId: string) => Promise<unknown>
): Promise<Response> {
  if (!isSameOriginRequest(request)) return respond(403);

  try {
    const { workspaceId } = await getCurrentWorkspace();
    // A page left open after another teacher signs in must not mix their work.
    // The header only stops the request. It never selects a workspace.
    if (request.headers.get(DRAFT_WORKSPACE_HEADER) !== workspaceId) {
      return respond(409);
    }
    const result = await run(workspaceId);
    return result instanceof Response ? result : respond(200, result);
  } catch (error) {
    if (error instanceof CurrentWorkspaceError) return respond(403);
    if (error instanceof InvalidDraftRequestError) return respond(400);
    captureOperationalError(operation, error);
    return respond(500);
  }
}

/** Refuses a request that says it is too large before reading it. */
export async function readDraftBody(
  request: Request,
  maxBytes: number
): Promise<Uint8Array<ArrayBuffer>> {
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > maxBytes) throw new InvalidDraftRequestError();
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.byteLength > maxBytes) throw new InvalidDraftRequestError();
  return bytes;
}
