import {
  CurrentWorkspaceError,
  getCurrentWorkspace,
} from "@/lib/auth/get-current-workspace";
import {
  DRAFT_WORKSPACE_HEADER,
  isDraftIdentifier,
  isDraftRevision,
  type DiscardDraftRequest,
  type ReplaceDraftKeyRequest,
  type SealedSaveRequest,
} from "@/lib/drafts/draft-sync";
import {
  discardDraftForWorkspace,
  listDraftsForWorkspace,
  replaceDraftKeyForWorkspace,
  saveDraftForWorkspace,
} from "@/lib/drafts/evidence-drafts";
import { isSealedDraft } from "@/lib/drafts/sealed-form";
import { captureOperationalError } from "@/lib/monitoring/capture-operational-error";
import {
  isSameOriginRequest,
  PRIVATE_RESPONSE_HEADERS,
} from "@/lib/security/same-origin-request";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";
import { isObject } from "@/lib/validation/is-object";

type DraftOperation =
  | "draft.list"
  | "draft.save"
  | "draft.discard"
  | "draft.key";

class InvalidDraftRequestError extends Error {}

function respond(status: number, body: unknown = null): Response {
  return Response.json(body, { status, headers: PRIVATE_RESPONSE_HEADERS });
}

/**
 * Draft sync uses a route because Server Actions from one page run in turn, so
 * a slow autosave would hold up the teacher's approval.
 */
async function handle(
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
    return respond(200, await run(workspaceId));
  } catch (error) {
    if (error instanceof CurrentWorkspaceError) return respond(403);
    if (error instanceof InvalidDraftRequestError) return respond(400);
    captureOperationalError(operation, error);
    return respond(500);
  }
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > INPUT_LIMITS.draftRequestJson) {
    throw new InvalidDraftRequestError();
  }

  const text = await request.text();
  let body: unknown;
  try {
    body = text.length <= INPUT_LIMITS.draftRequestJson && JSON.parse(text);
  } catch {
    body = null;
  }
  if (!isObject(body)) throw new InvalidDraftRequestError();
  return body;
}

function readDraftReference({
  id,
  revision,
}: Record<string, unknown>): DiscardDraftRequest {
  if (!isDraftIdentifier(id) || !isDraftRevision(revision)) {
    throw new InvalidDraftRequestError();
  }
  return { id, revision };
}

/** Anything that is not sealed is refused before it goes any further. */
function readSaveRequest(body: Record<string, unknown>): SealedSaveRequest {
  const { writeId, keyId, ageMs, content } = body;
  if (
    !isSealedDraft(content) ||
    !isDraftIdentifier(writeId) ||
    !isDraftIdentifier(keyId) ||
    typeof ageMs !== "number" ||
    !Number.isFinite(ageMs)
  ) {
    throw new InvalidDraftRequestError();
  }
  return { ...readDraftReference(body), writeId, keyId, ageMs, content };
}

function readKeyRequest({
  from,
  to,
}: Record<string, unknown>): ReplaceDraftKeyRequest {
  if ((from !== null && !isDraftIdentifier(from)) || !isDraftIdentifier(to)) {
    throw new InvalidDraftRequestError();
  }
  return { from, to };
}

export async function GET(request: Request): Promise<Response> {
  return handle(request, "draft.list", (workspaceId) =>
    listDraftsForWorkspace(workspaceId)
  );
}

/** Sets which draft code this teacher's devices use, by its one-way label. */
export async function POST(request: Request): Promise<Response> {
  return handle(request, "draft.key", async (workspaceId) =>
    replaceDraftKeyForWorkspace(
      workspaceId,
      readKeyRequest(await readBody(request))
    )
  );
}

export async function PUT(request: Request): Promise<Response> {
  return handle(request, "draft.save", async (workspaceId) =>
    saveDraftForWorkspace(workspaceId, readSaveRequest(await readBody(request)))
  );
}

export async function DELETE(request: Request): Promise<Response> {
  return handle(request, "draft.discard", async (workspaceId) =>
    discardDraftForWorkspace(
      workspaceId,
      readDraftReference(await readBody(request))
    )
  );
}
