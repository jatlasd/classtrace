import "server-only";

import {
  DRAFT_LIFETIME_MS,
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
import {
  isSealedPhoto,
  type SealedDraft,
  type SealedPhoto,
} from "@/lib/drafts/sealed-form";
import { prisma } from "@/lib/db/prisma";
import { isPrismaErrorCode } from "@/lib/db/prisma-error";
import { withSerializableTransactionRetry } from "@/lib/db/serializable-transaction";
import {
  EvidenceDraftOutcome,
  Prisma,
  type EvidenceDraft,
} from "@/lib/generated/prisma/client";
import { captureOperationalError } from "@/lib/monitoring/capture-operational-error";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

/**
 * Keeps drafts this server cannot read. Everything here works from IDs,
 * revisions and dates, because the key that opens a draft never reaches it.
 */

type DraftKey = { workspaceId: string; id: string };
type DraftDatabase = Pick<Prisma.TransactionClient, "evidenceDraft">;

const ENDED_AS = { APPROVED: "approved", DISCARDED: "discarded" } as const;

/** An ended draft keeps its ID and nothing the teacher made. */
const ERASED = {
  keyId: null,
  sealedDraft: null,
  photoId: null,
  sealedPhoto: null,
};

/** The sealed photo is left out, so listing drafts never loads one. */
const VERSION = {
  id: true,
  revision: true,
  writeId: true,
  capturedAt: true,
  expiresAt: true,
  endedAs: true,
  sealedDraft: true,
} satisfies Prisma.EvidenceDraftSelect;

type VersionRow = Pick<EvidenceDraft, keyof typeof VERSION>;

function toVersion(row: VersionRow): SealedVersion {
  return {
    id: row.id,
    revision: row.revision,
    writeId: row.writeId,
    capturedAt: row.capturedAt.getTime(),
    expiresAt: row.expiresAt.getTime(),
    // A database constraint accepts only the sealed form for an open draft.
    // eslint-disable-next-line no-restricted-syntax
    content: row.sealedDraft as SealedDraft,
  };
}

/** What a device finds when the draft is not in the state it last saw. */
async function currentState(
  database: DraftDatabase,
  { workspaceId, id }: DraftKey,
  now: Date
): Promise<DraftMoved<SealedVersion>> {
  const row = await database.evidenceDraft.findUnique({
    where: { workspaceId_id: { workspaceId, id }, expiresAt: { gt: now } },
    select: VERSION,
  });
  if (!row) return { status: "ended", as: "expired" };
  return row.endedAs
    ? { status: "ended", as: ENDED_AS[row.endedAs] }
    : { status: "changed", draft: toVersion(row) };
}

/**
 * Expired drafts can never be opened again, so this only frees them. It covers
 * every workspace because a teacher who stops signing in would otherwise keep
 * theirs, and ClassTrace has no scheduled jobs.
 */
async function deleteExpiredDrafts(now: Date): Promise<void> {
  try {
    await prisma.evidenceDraft.deleteMany({ where: { expiresAt: { lte: now } } });
  } catch (error) {
    captureOperationalError("draft.list", error);
  }
}

async function currentKeyId(workspaceId: string): Promise<string | null> {
  const workspace = await prisma.workspace.findUniqueOrThrow({
    where: { id: workspaceId },
    select: { draftKeyId: true },
  });
  return workspace.draftKeyId;
}

export async function listDraftsForWorkspace(
  workspaceId: string,
  now = new Date()
): Promise<SealedListing> {
  await deleteExpiredDrafts(now);
  const [keyId, rows, photos] = await Promise.all([
    currentKeyId(workspaceId),
    prisma.evidenceDraft.findMany({
      where: { workspaceId, expiresAt: { gt: now } },
      orderBy: { capturedAt: "desc" },
      select: VERSION,
    }),
    prisma.evidenceDraft.findMany({
      where: { workspaceId, expiresAt: { gt: now }, sealedPhoto: { not: null } },
      select: { photoId: true },
    }),
  ]);

  const listing: SealedListing = {
    keyId,
    drafts: [],
    ended: [],
    photoIds: photos.flatMap(({ photoId }) => photoId ?? []),
  };
  for (const row of rows) {
    if (row.endedAs) listing.ended.push({ id: row.id, as: ENDED_AS[row.endedAs] });
    else listing.drafts.push(toVersion(row));
  }
  return listing;
}

/**
 * Names the code a teacher's devices use, or replaces one nobody has any more.
 * Nothing else can open the drafts an old code protects, so replacing it either
 * deletes them, when the teacher chose that, or does not happen while there are
 * any. If another device got there first, nothing changes. Either way this
 * returns the current one.
 */
export async function replaceDraftKeyForWorkspace(
  workspaceId: string,
  { from, to, deleteDrafts }: ReplaceDraftKeyRequest
): Promise<{ keyId: string | null }> {
  await withSerializableTransactionRetry(() =>
    prisma.$transaction(
      async (transaction) => {
        if (from !== null && deleteDrafts) {
          await transaction.evidenceDraft.updateMany({
            where: { workspaceId, keyId: from },
            data: {
              ...ERASED,
              endedAs: EvidenceDraftOutcome.DISCARDED,
              revision: { increment: 1 },
            },
          });
        }
        await transaction.workspace.updateMany({
          where: { id: workspaceId, draftKeyId: from },
          data: { draftKeyId: to },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    )
  ).catch((error: unknown) => {
    // The database refuses to rename a key that an open draft still needs.
    if (deleteDrafts || !isPrismaErrorCode(error, "P2003")) throw error;
  });
  return { keyId: await currentKeyId(workspaceId) };
}

/** Serialize only writes that can consume another slot in this workspace.
 * The count runs after the lock so it sees the previous writer's commit. */
function withDraftCapacity<T>(
  workspaceId: string,
  write: (database: DraftDatabase) => Promise<T>
): Promise<T> {
  return withSerializableTransactionRetry(() =>
    prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw(Prisma.sql`
        SELECT "id" FROM "Workspace" WHERE "id" = ${workspaceId} FOR NO KEY UPDATE
      `);
      return write(transaction);
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted })
  );
}

async function createDraft(
  key: DraftKey,
  { writeId, ageMs, keyId, photoId, content }: SealedSaveRequest,
  now: Date
): Promise<SealedSaveResult | null> {
  if (ageMs >= DRAFT_LIFETIME_MS) return { status: "ended", as: "expired" };
  const capturedAt = new Date(now.getTime() - Math.max(0, ageMs));
  const expiresAt = new Date(capturedAt.getTime() + DRAFT_LIFETIME_MS);

  return withDraftCapacity<SealedSaveResult | null>(key.workspaceId, async (database) => {
    const openDrafts = await database.evidenceDraft.count({
      where: {
        workspaceId: key.workspaceId,
        endedAs: null,
        expiresAt: { gt: now },
        id: { not: key.id },
      },
    });
    if (openDrafts >= INPUT_LIMITS.openDraftsPerWorkspace) {
      return {
        status: "rejected",
        error: `You have ${INPUT_LIMITS.openDraftsPerWorkspace} drafts waiting. Approve or delete some to sync this one.`,
      };
    }

    const { count } = await database.evidenceDraft.createMany({
      data: [
        {
          ...key,
          keyId,
          sealedDraft: content,
          photoId,
          writeId,
          capturedAt,
          expiresAt,
        },
      ],
      skipDuplicates: true,
    });
    return count === 1
      ? { status: "saved", revision: 1, expiresAt: expiresAt.getTime() }
      : null;
  });
}

async function updateDraft(
  key: DraftKey,
  { revision, writeId, keyId, photoId, content }: SealedSaveRequest,
  now: Date
): Promise<SealedSaveResult | null> {
  const update = async (
    where: Prisma.EvidenceDraftWhereInput,
    data: Prisma.EvidenceDraftUncheckedUpdateManyInput
  ) => {
    const [saved] = await prisma.evidenceDraft.updateManyAndReturn({
      where: { ...key, revision, endedAs: null, expiresAt: { gt: now }, ...where },
      data: {
        keyId,
        sealedDraft: content,
        writeId,
        revision: { increment: 1 },
        ...data,
      },
      select: { revision: true, expiresAt: true },
    });
    return saved;
  };
  // Most edits keep the photo. Any other photo is erased with the change.
  const saved =
    (await update({ photoId }, {})) ??
    (await update({}, { photoId, sealedPhoto: null }));
  return saved
    ? {
        status: "saved",
        revision: saved.revision,
        expiresAt: saved.expiresAt.getTime(),
      }
    : null;
}

/** Saves only over the version the device last saw, so no work is overwritten. */
export async function saveDraftForWorkspace(
  workspaceId: string,
  request: SealedSaveRequest,
  now = new Date()
): Promise<SealedSaveResult> {
  const key = { workspaceId, id: request.id };
  const write = request.revision === 0 ? createDraft : updateDraft;
  try {
    return (await write(key, request, now)) ?? currentState(prisma, key, now);
  } catch (error) {
    // The database refuses a draft that the teacher's current code cannot open.
    if (!isPrismaErrorCode(error, "P2003")) throw error;
    return { status: "other_key", keyId: await currentKeyId(workspaceId) };
  }
}

/** Keeps the photo an open draft already names. The bytes stay sealed. */
export async function saveDraftPhotoForWorkspace(
  workspaceId: string,
  { draftId, photoId }: DraftPhotoReference,
  photo: SealedPhoto,
  now = new Date()
): Promise<SavePhotoResult> {
  return withDraftCapacity<SavePhotoResult>(workspaceId, async (database) => {
    const open = { workspaceId, endedAs: null, expiresAt: { gt: now } };
    const photoCount = await database.evidenceDraft.count({
      where: { ...open, id: { not: draftId }, sealedPhoto: { not: null } },
    });
    if (photoCount >= INPUT_LIMITS.draftPhotosPerWorkspace) {
      return {
        status: "rejected",
        error: `You have ${INPUT_LIMITS.draftPhotosPerWorkspace} draft photos waiting. Approve or delete some to sync this one.`,
      };
    }
    const { count } = await database.evidenceDraft.updateMany({
      where: { ...open, id: draftId, photoId },
      data: { sealedPhoto: photo },
    });
    return { status: count === 1 ? "saved" : "not_wanted" };
  });
}

export async function readDraftPhotoForWorkspace(
  workspaceId: string,
  { draftId, photoId }: DraftPhotoReference,
  now = new Date()
): Promise<SealedPhoto | null> {
  const draft = await prisma.evidenceDraft.findFirst({
    where: {
      workspaceId,
      id: draftId,
      photoId,
      endedAs: null,
      expiresAt: { gt: now },
    },
    select: { sealedPhoto: true },
  });
  const photo = draft?.sealedPhoto;
  return photo && isSealedPhoto(photo) ? photo : null;
}

/**
 * Ends the version the device last saw, or returns false if that is not the
 * current one. A draft the server never received still gets its empty row, so a
 * delayed save cannot bring it back.
 */
async function endDraft(
  database: DraftDatabase,
  key: DraftKey,
  revision: number,
  endedAs: EvidenceDraftOutcome,
  now: Date
): Promise<boolean> {
  const writeId = crypto.randomUUID();
  const { count } =
    revision === 0
      ? await database.evidenceDraft.createMany({
          data: [
            {
              ...key,
              endedAs,
              writeId,
              capturedAt: now,
              expiresAt: new Date(now.getTime() + DRAFT_LIFETIME_MS),
            },
          ],
          skipDuplicates: true,
        })
      : await database.evidenceDraft.updateMany({
          where: { ...key, revision, endedAs: null, expiresAt: { gt: now } },
          data: { ...ERASED, endedAs, writeId, revision: { increment: 1 } },
        });
  return count === 1;
}

export async function discardDraftForWorkspace(
  workspaceId: string,
  { id, revision }: DiscardDraftRequest,
  now = new Date()
): Promise<DraftMoved<SealedVersion>> {
  const key = { workspaceId, id };
  const discarded = await endDraft(
    prisma,
    key,
    revision,
    EvidenceDraftOutcome.DISCARDED,
    now
  );
  return discarded
    ? { status: "ended", as: "discarded" }
    : currentState(prisma, key, now);
}

/** The draft being approved is not the version the teacher reviewed. */
export class DraftNotCurrentError extends Error {
  constructor(readonly moved: DraftMoved<SealedVersion>) {
    super("The approved draft is no longer current.");
  }
}

/** Runs inside the transaction that saves the evidence, so both or neither happen. */
export async function closeApprovedDraft(
  transaction: DraftDatabase,
  key: DraftKey,
  revision: number,
  now: Date
): Promise<void> {
  const approved = await endDraft(
    transaction,
    key,
    revision,
    EvidenceDraftOutcome.APPROVED,
    now
  );
  if (!approved) {
    throw new DraftNotCurrentError(await currentState(transaction, key, now));
  }
}
