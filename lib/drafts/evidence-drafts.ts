import "server-only";

import {
  DRAFT_LIFETIME_MS,
  parseDraftContent,
  type DiscardDraftRequest,
  type DraftListing,
  type DraftMoved,
  type DraftVersion,
  type SaveDraftRequest,
  type SaveDraftResult,
} from "@/lib/drafts/draft-content";
import { resolveDraftStudent } from "@/lib/drafts/draft-review";
import { prisma } from "@/lib/db/prisma";
import { isPrismaErrorCode } from "@/lib/db/prisma-error";
import {
  EvidenceDraftOutcome,
  Prisma,
  type EvidenceDraft,
} from "@/lib/generated/prisma/client";
import { captureOperationalError } from "@/lib/monitoring/capture-operational-error";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

type DraftKey = { workspaceId: string; id: string };
type DraftDatabase = Pick<Prisma.TransactionClient, "evidenceDraft">;

const ENDED_AS = { APPROVED: "approved", DISCARDED: "discarded" } as const;

/** An ended draft keeps its ID and nothing about the student. */
const ERASED = { content: Prisma.DbNull, rosterStudentId: null };

function toVersion(row: EvidenceDraft): DraftVersion | null {
  const content = parseDraftContent(row.content);
  return (
    content && {
      id: row.id,
      revision: row.revision,
      writeId: row.writeId,
      capturedAt: row.capturedAt.getTime(),
      expiresAt: row.expiresAt.getTime(),
      content,
    }
  );
}

/** What a device finds when the draft is not in the state it last saw. */
async function currentState(
  database: DraftDatabase,
  { workspaceId, id }: DraftKey,
  now: Date
): Promise<DraftMoved> {
  const row = await database.evidenceDraft.findUnique({
    where: { workspaceId_id: { workspaceId, id }, expiresAt: { gt: now } },
  });
  if (!row) return { status: "ended", as: "expired" };
  if (row.endedAs) return { status: "ended", as: ENDED_AS[row.endedAs] };

  const draft = toVersion(row);
  if (!draft) throw new Error("A stored draft could not be read.");
  return { status: "changed", draft };
}

/**
 * Expired drafts can never be read again, so this only frees them. It covers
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

export async function listDraftsForWorkspace(
  workspaceId: string,
  now = new Date()
): Promise<DraftListing> {
  await deleteExpiredDrafts(now);
  const rows = await prisma.evidenceDraft.findMany({
    where: { workspaceId, expiresAt: { gt: now } },
    orderBy: { capturedAt: "desc" },
  });

  const listing: DraftListing = { drafts: [], ended: [] };
  for (const row of rows) {
    if (row.endedAs) {
      listing.ended.push({ id: row.id, as: ENDED_AS[row.endedAs] });
      continue;
    }
    const draft = toVersion(row);
    if (draft) listing.drafts.push(draft);
    else {
      captureOperationalError(
        "draft.list",
        new Error("A stored draft could not be read.")
      );
    }
  }
  return listing;
}

async function createDraft(
  key: DraftKey,
  { writeId, ageMs }: SaveDraftRequest,
  stored: Pick<
    Prisma.EvidenceDraftUncheckedCreateInput,
    "content" | "rosterStudentId"
  >,
  now: Date
): Promise<SaveDraftResult | null> {
  if (ageMs >= DRAFT_LIFETIME_MS) return { status: "ended", as: "expired" };
  const capturedAt = new Date(now.getTime() - Math.max(0, ageMs));
  const expiresAt = new Date(capturedAt.getTime() + DRAFT_LIFETIME_MS);

  const openDrafts = await prisma.evidenceDraft.count({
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

  const { count } = await prisma.evidenceDraft.createMany({
    data: [{ ...key, ...stored, writeId, capturedAt, expiresAt }],
    skipDuplicates: true,
  });
  return count === 1
    ? { status: "saved", revision: 1, expiresAt: expiresAt.getTime() }
    : null;
}

async function updateDraft(
  key: DraftKey,
  { revision, writeId }: SaveDraftRequest,
  stored: Pick<
    Prisma.EvidenceDraftUncheckedUpdateManyInput,
    "content" | "rosterStudentId"
  >,
  now: Date
): Promise<SaveDraftResult | null> {
  const [saved] = await prisma.evidenceDraft.updateManyAndReturn({
    where: { ...key, revision, endedAs: null, expiresAt: { gt: now } },
    data: { ...stored, writeId, revision: { increment: 1 } },
    select: { revision: true, expiresAt: true },
  });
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
  request: SaveDraftRequest,
  now = new Date()
): Promise<SaveDraftResult> {
  const key = { workspaceId, id: request.id };
  const write = request.revision === 0 ? createDraft : updateDraft;
  const { content } = request;

  let saved: SaveDraftResult | null;
  try {
    saved = await write(
      key,
      request,
      { content, rosterStudentId: content.rosterStudentId },
      now
    );
  } catch (error) {
    if (!isPrismaErrorCode(error, "P2003")) throw error;
    // The chosen student is not in this workspace any more. The draft keeps the
    // choice, which no longer resolves, so the teacher has to choose again.
    saved = await write(key, request, { content, rosterStudentId: null }, now);
  }
  return saved ?? currentState(prisma, key, now);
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
              ...ERASED,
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
): Promise<DraftMoved> {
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
  constructor(readonly moved: DraftMoved) {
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

/**
 * Deleting a student ends their drafts, so no device can save them again. That
 * includes drafts the teacher sees as theirs only because the note names them.
 */
export async function discardStudentDrafts(
  transaction: Pick<Prisma.TransactionClient, "evidenceDraft" | "rosterStudent">,
  { workspaceId, rosterStudentId }: { workspaceId: string; rosterStudentId: string }
): Promise<void> {
  const student = await transaction.rosterStudent.findFirst({
    where: { id: rosterStudentId, workspaceId },
    select: { id: true, displayName: true, mentionHandle: true },
  });
  if (!student) return;

  const unassigned = await transaction.evidenceDraft.findMany({
    where: { workspaceId, rosterStudentId: null, endedAs: null },
    select: { id: true, content: true },
  });
  const onlyThem = [{ ...student, classGroupName: null }];
  const named = unassigned.filter((draft) => {
    const content = parseDraftContent(draft.content);
    return (
      content && resolveDraftStudent(content, onlyThem).status === "resolved"
    );
  });

  await transaction.evidenceDraft.updateMany({
    where: {
      workspaceId,
      OR: [{ rosterStudentId }, { id: { in: named.map(({ id }) => id) } }],
    },
    data: {
      ...ERASED,
      endedAs: EvidenceDraftOutcome.DISCARDED,
      revision: { increment: 1 },
    },
  });
}
