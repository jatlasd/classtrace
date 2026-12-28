import {
  handleDraftRequest,
  InvalidDraftRequestError,
  readDraftBody,
} from "@/lib/drafts/draft-request";
import {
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
import { INPUT_LIMITS } from "@/lib/validation/input-limits";
import { isObject } from "@/lib/validation/is-object";

async function readJson(request: Request): Promise<Record<string, unknown>> {
  const bytes = await readDraftBody(request, INPUT_LIMITS.draftRequestJson);
  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(bytes));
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
  const { writeId, keyId, photoId, ageMs, content } = body;
  if (
    !isSealedDraft(content) ||
    !isDraftIdentifier(writeId) ||
    !isDraftIdentifier(keyId) ||
    (photoId !== null && !isDraftIdentifier(photoId)) ||
    typeof ageMs !== "number" ||
    !Number.isFinite(ageMs)
  ) {
    throw new InvalidDraftRequestError();
  }
  return {
    ...readDraftReference(body),
    writeId,
    keyId,
    photoId,
    ageMs,
    content,
  };
}

function readKeyRequest({
  from,
  to,
  deleteDrafts,
}: Record<string, unknown>): ReplaceDraftKeyRequest {
  if (
    (from !== null && !isDraftIdentifier(from)) ||
    !isDraftIdentifier(to) ||
    typeof deleteDrafts !== "boolean"
  ) {
    throw new InvalidDraftRequestError();
  }
  return { from, to, deleteDrafts };
}

export async function GET(request: Request): Promise<Response> {
  return handleDraftRequest(request, "draft.list", (workspaceId) =>
    listDraftsForWorkspace(workspaceId)
  );
}

/** Sets which draft code this teacher's devices use, by its one-way label. */
export async function POST(request: Request): Promise<Response> {
  return handleDraftRequest(request, "draft.key", async (workspaceId) =>
    replaceDraftKeyForWorkspace(
      workspaceId,
      readKeyRequest(await readJson(request))
    )
  );
}

export async function PUT(request: Request): Promise<Response> {
  return handleDraftRequest(request, "draft.save", async (workspaceId) =>
    saveDraftForWorkspace(workspaceId, readSaveRequest(await readJson(request)))
  );
}

export async function DELETE(request: Request): Promise<Response> {
  return handleDraftRequest(request, "draft.discard", async (workspaceId) =>
    discardDraftForWorkspace(
      workspaceId,
      readDraftReference(await readJson(request))
    )
  );
}
