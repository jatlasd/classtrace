import {
  handleDraftRequest,
  InvalidDraftRequestError,
  readDraftBody,
} from "@/lib/drafts/draft-request";
import {
  isDraftIdentifier,
  type DraftPhotoReference,
} from "@/lib/drafts/draft-sync";
import {
  readDraftPhotoForWorkspace,
  saveDraftPhotoForWorkspace,
} from "@/lib/drafts/evidence-drafts";
import { isSealedPhoto } from "@/lib/drafts/sealed-form";
import { PRIVATE_RESPONSE_HEADERS } from "@/lib/security/same-origin-request";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

function readPhotoReference(request: Request): DraftPhotoReference {
  const query = new URL(request.url).searchParams;
  const draftId = query.get("draftId");
  const photoId = query.get("photoId");
  if (!isDraftIdentifier(draftId) || !isDraftIdentifier(photoId)) {
    throw new InvalidDraftRequestError();
  }
  return { draftId, photoId };
}

/** Returns the encrypted photo. It is not an image until a device opens it. */
export async function GET(request: Request): Promise<Response> {
  return handleDraftRequest(request, "draft.photo-read", async (workspaceId) => {
    const photo = await readDraftPhotoForWorkspace(
      workspaceId,
      readPhotoReference(request)
    );
    return new Response(photo, {
      status: photo ? 200 : 404,
      headers: {
        ...PRIVATE_RESPONSE_HEADERS,
        "Content-Type": "application/octet-stream",
      },
    });
  });
}

export async function PUT(request: Request): Promise<Response> {
  return handleDraftRequest(request, "draft.photo-save", async (workspaceId) => {
    const reference = readPhotoReference(request);
    const photo = await readDraftBody(request, INPUT_LIMITS.sealedPhotoBytes);
    if (!isSealedPhoto(photo)) throw new InvalidDraftRequestError();
    return saveDraftPhotoForWorkspace(workspaceId, reference, photo);
  });
}
