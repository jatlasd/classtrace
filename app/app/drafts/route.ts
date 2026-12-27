import {
  CurrentWorkspaceError,
  getCurrentWorkspace,
} from "@/lib/auth/get-current-workspace";
import {
  isDraftIdentifier,
  isDraftRevision,
  parseDraftContent,
  type DiscardDraftRequest,
  type SaveDraftRequest,
} from "@/lib/drafts/draft-content";
import { DRAFT_WORKSPACE_HEADER } from "@/lib/drafts/draft-transport";
import {
  discardDraftForWorkspace,
  listDraftsForWorkspace,
  saveDraftForWorkspace,
} from "@/lib/drafts/evidence-drafts";
import { captureOperationalError } from "@/lib/monitoring/capture-operational-error";
import {
  isSameOriginRequest,
  PRIVATE_RESPONSE_HEADERS,
} from "@/lib/security/same-origin-request";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";
import { isObject } from "@/lib/validation/is-object";

type DraftOperation = "draft.list" | "draft.save" | "draft.discard";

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

function readSaveRequest(body: Record<string, unknown>): SaveDraftRequest {
  const { writeId, ageMs } = body;
  const content = parseDraftContent(body.content);
  if (
    !content ||
    !isDraftIdentifier(writeId) ||
    typeof ageMs !== "number" ||
    !Number.isFinite(ageMs)
  ) {
    throw new InvalidDraftRequestError();
  }
  return { ...readDraftReference(body), writeId, ageMs, content };
}

export async function GET(request: Request): Promise<Response> {
  return handle(request, "draft.list", (workspaceId) =>
    listDraftsForWorkspace(workspaceId)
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
