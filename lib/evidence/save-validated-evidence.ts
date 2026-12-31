import "server-only";

import { Prisma } from "@/lib/generated/prisma/client";
import { normalizeTag } from "@/lib/format-tag";
import { prisma } from "@/lib/db/prisma";
import { withSerializableTransactionRetry } from "@/lib/db/serializable-transaction";
import {
  isDraftIdentifier,
  isDraftRevision,
  type DraftMoved,
  type SealedVersion,
} from "@/lib/drafts/draft-sync";
import {
  closeApprovedDraft,
  DraftNotCurrentError,
} from "@/lib/drafts/evidence-drafts";
import { captureOperationalError } from "@/lib/monitoring/capture-operational-error";
import {
  dateKeyAtOffset,
  isDateKey,
  isTimezoneOffset,
  startOfDateKey,
} from "@/lib/evidence/date-key";
import { getSavedEvidenceClassificationByLabel } from "@/lib/evidence/evidence-classifications";
import {
  validateAndNormalizeEvidencePhoto,
  type ValidatedEvidencePhoto,
} from "@/lib/evidence/evidence-photo";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

type RosterStudentFindFirstArgs = {
  where: {
    id: string;
    workspaceId: string;
    archivedAt: null;
  };
  select: {
    id: true;
    workspaceId: true;
    classGroupId: true;
    archivedAt: true;
    classGroup: {
      select: {
        id: true;
        workspaceId: true;
        archivedAt: true;
      };
    };
  };
};

type EvidenceRecordCreateData = {
  workspaceId: string;
  rosterStudentId: string;
  classGroupId?: string;
  evidenceDate: Date;
  evidenceNote?: string;
  summary?: string;
  evidenceType?: string;
  topic?: string;
  performance?: string;
  behavior?: string;
  tags: string[];
  followUpNeeded: boolean;
  followUpNotes?: string;
  sourceDraftId: string;
  validatedAt: Date;
  photo?: {
    create: ValidatedEvidencePhoto & { workspaceId: string };
  };
};

type EvidenceRecordCreateArgs = {
  versionId?: string;
  data: EvidenceRecordCreateData;
  /** The draft version the teacher reviewed. It ends with the same save. */
  draftRevision: number;
  select: {
    id: true;
  };
};

type RosterStudentRecord = {
  id: string;
  workspaceId: string;
  classGroupId: string | null;
  archivedAt: Date | null;
  classGroup: {
    id: string;
    workspaceId: string;
    archivedAt: Date | null;
  } | null;
};

type EvidenceRecordCreateResult = {
  id: string;
  isFirstWorkspaceEvidence: boolean;
};

type SourceDraftKey = Pick<
  EvidenceRecordCreateData,
  "workspaceId" | "sourceDraftId"
>;

type SavedDraftEvidence = EvidenceRecordCreateResult & {
  otherVersion?: boolean;
  rosterStudentId: string;
  evidenceDate: Date;
  evidenceNote: string | null;
  evidenceType: string | null;
  topic: string | null;
  performance: string | null;
  behavior: string | null;
  tags: string[];
  followUpNotes: string | null;
  photo: { imageData: Uint8Array } | null;
};

export type SaveValidatedEvidenceDatabase = {
  rosterStudent: {
    findFirst(args: RosterStudentFindFirstArgs): Promise<RosterStudentRecord | null>;
  };
  evidenceRecord: {
    findBySourceDraft(key: SourceDraftKey, versionId?: string): Promise<SavedDraftEvidence | null>;
    create(args: EvidenceRecordCreateArgs): Promise<EvidenceRecordCreateResult>;
  };
};

export type SaveValidatedEvidenceInput = {
  /** Browser-generated draft ID. Retries of one approved draft must reuse it. */
  sourceDraftId: string;
  /** A split version closes its own row but shares the capture ID. */
  versionId?: string;
  /** The saved version the teacher reviewed, or 0 if it was never synced. */
  draftRevision: number;
  rosterStudentId: string;
  evidenceDate: string;
  evidenceDateOffsetMinutes: number;
  evidenceNote?: string;
  summary?: string;
  evidenceType?: string;
  topic?: string;
  performance?: string;
  behavior?: string[];
  tags: string[];
  followUpNotes?: string[];
  photoBytes?: Uint8Array;
};

/** What the teacher approved, before its draft ID and photo are attached. */
export type ReviewedEvidenceInput = Omit<
  SaveValidatedEvidenceInput,
  "sourceDraftId" | "versionId" | "draftRevision" | "photoBytes"
>;

export type SaveValidatedEvidenceSuccess = {
  success: true;
  evidenceId: string;
  isFirstWorkspaceEvidence: boolean;
};

export type SaveValidatedEvidenceResult =
  | SaveValidatedEvidenceSuccess
  | {
      success: false;
      error: string;
      /** The draft changed or ended somewhere else, so nothing was saved. */
      draft?: DraftMoved<SealedVersion>;
      /** The capture's other version is already evidence. This one is still open. */
      otherVersionSaved?: true;
    };

type SaveValidatedEvidenceForWorkspaceArgs = {
  workspaceId: string;
  workspaceCreatedAt: Date;
  input: SaveValidatedEvidenceInput;
  now?: Date;
};

class ActiveEvidenceOwnerChangedError extends Error {}

const evidenceDatabase: SaveValidatedEvidenceDatabase = {
  rosterStudent: {
    findFirst: (args) => prisma.rosterStudent.findFirst(args),
  },
  evidenceRecord: {
    findBySourceDraft: async (key, versionId) => {
      const evidence = await prisma.evidenceRecord.findUnique({
        where: { workspaceId_sourceDraftId: key },
        select: {
          id: true,
          rosterStudentId: true,
          evidenceDate: true,
          evidenceNote: true,
          evidenceType: true,
          topic: true,
          performance: true,
          behavior: true,
          tags: true,
          followUpNotes: true,
          photo: { select: { imageData: true } },
        },
      });
      if (!evidence) return null;

      // The unique evidence ID belongs to the capture. Only the approved
      // version has an APPROVED tombstone. A sibling must remain available.
      const version = await prisma.evidenceDraft.findUnique({
        where: { workspaceId_id: {
          workspaceId: key.workspaceId,
          id: versionId ?? key.sourceDraftId,
        } },
        select: { endedAs: true },
      });
      const evidenceCount = await prisma.evidenceRecord.count({
        where: { workspaceId: key.workspaceId },
      });
      return {
        ...evidence,
        otherVersion: version ? version.endedAs !== "APPROVED" : Boolean(versionId),
        isFirstWorkspaceEvidence: evidenceCount === 1,
      };
    },
    create: (args) =>
      withSerializableTransactionRetry(() =>
        prisma.$transaction(
          async (transaction) => {
            const student = await transaction.rosterStudent.findFirst({
              where: {
                id: args.data.rosterStudentId,
                workspaceId: args.data.workspaceId,
                classGroupId: args.data.classGroupId,
                archivedAt: null,
                classGroup: {
                  workspaceId: args.data.workspaceId,
                  archivedAt: null,
                },
              },
              select: { id: true },
            });

            if (!student) {
              throw new ActiveEvidenceOwnerChangedError();
            }

            await closeApprovedDraft(
              transaction,
              { workspaceId: args.data.workspaceId, id: args.versionId ?? args.data.sourceDraftId },
              args.draftRevision,
              args.data.validatedAt
            );

            const existingEvidenceCount = await transaction.evidenceRecord.count({
              where: { workspaceId: args.data.workspaceId },
            });
            const { photo, ...evidenceData } = args.data;
            const evidence = await transaction.evidenceRecord.create({
              data: evidenceData,
              select: args.select,
            });
            if (photo) {
              await transaction.evidencePhoto.create({
                data: {
                  ...photo.create,
                  imageData: new Uint8Array(photo.create.imageData),
                  evidenceRecordId: evidence.id,
                },
                select: { id: true },
              });
            }

            return {
              ...evidence,
              isFirstWorkspaceEvidence: existingEvidenceCount === 0,
            };
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
        )
      ),
  },
};

function normalizeRequiredText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeOptionalText(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed || undefined;
}

type NormalizedListResult =
  | { success: true; values: string[] }
  | { success: false; error: string };

function normalizeBoundedList(
  values: unknown,
  options: {
    label: string;
    maxItems: number;
    maxItemLength: number;
  }
): NormalizedListResult {
  if (values === undefined) {
    return { success: true, values: [] };
  }

  if (!Array.isArray(values)) {
    return { success: false, error: `${options.label} must be a list.` };
  }

  if (values.length > options.maxItems) {
    return {
      success: false,
      error: `Use ${options.maxItems} ${options.label.toLowerCase()} or fewer.`,
    };
  }

  const normalized: string[] = [];
  for (const value of values) {
    if (typeof value !== "string") {
      return { success: false, error: `${options.label} must contain text only.` };
    }

    const item = value.trim();
    if (item.length > options.maxItemLength) {
      return {
        success: false,
        error: `Each ${options.label.toLowerCase()} item must be ${options.maxItemLength.toLocaleString()} characters or fewer.`,
      };
    }

    if (item) {
      normalized.push(item);
    }
  }

  return { success: true, values: normalized };
}

const LOCAL_NOON_MS = 12 * 60 * 60_000;

function normalizeEvidenceDate(
  value: unknown,
  offsetMinutes: unknown,
  workspaceCreatedAt: Date,
  fallback: Date
): Date | null {
  if (
    typeof value !== "string" ||
    !isDateKey(value) ||
    !isTimezoneOffset(offsetMinutes) ||
    value < dateKeyAtOffset(workspaceCreatedAt, offsetMinutes) ||
    value > dateKeyAtOffset(fallback, offsetMinutes)
  ) {
    return null;
  }

  return new Date(startOfDateKey(value, offsetMinutes).getTime() + LOCAL_NOON_MS);
}

function sameBytes(left?: Uint8Array, right?: Uint8Array): boolean {
  if (!left || !right) return left === right;
  return Buffer.from(left).equals(right);
}

/**
 * Compares everything the teacher approved. The summary and class are left out
 * because they are derived: a renamed or moved student must not make an
 * identical retry look like an edit.
 */
function matchesSavedEvidence(
  saved: SavedDraftEvidence,
  submitted: Omit<EvidenceRecordCreateData, "classGroupId">
): boolean {
  return (
    saved.rosterStudentId === submitted.rosterStudentId &&
    saved.evidenceDate.getTime() === submitted.evidenceDate.getTime() &&
    saved.evidenceNote === (submitted.evidenceNote ?? null) &&
    saved.evidenceType === (submitted.evidenceType ?? null) &&
    saved.topic === (submitted.topic ?? null) &&
    saved.performance === (submitted.performance ?? null) &&
    saved.behavior === (submitted.behavior ?? null) &&
    saved.followUpNotes === (submitted.followUpNotes ?? null) &&
    saved.tags.length === submitted.tags.length &&
    saved.tags.every((tag, index) => tag === submitted.tags[index]) &&
    sameBytes(saved.photo?.imageData, submitted.photo?.create.imageData)
  );
}

function resultForSavedDraft(
  saved: SavedDraftEvidence,
  submitted: Omit<EvidenceRecordCreateData, "classGroupId">
): SaveValidatedEvidenceResult {
  if (saved.otherVersion) {
    return {
      success: false,
      otherVersionSaved: true,
      error: "Another version is already saved. Check the saved evidence before deleting this draft.",
    };
  }
  if (!matchesSavedEvidence(saved, submitted)) {
    return {
      success: false,
      draft: { status: "ended", as: "approved" },
      error: "A different version of this draft is already saved.",
    };
  }

  return {
    success: true,
    evidenceId: saved.id,
    isFirstWorkspaceEvidence: saved.isFirstWorkspaceEvidence,
  };
}

export async function saveValidatedEvidenceForWorkspace(
  args: SaveValidatedEvidenceForWorkspaceArgs,
  database: SaveValidatedEvidenceDatabase = evidenceDatabase
): Promise<SaveValidatedEvidenceResult> {
  const sourceDraftId = normalizeRequiredText(args.input.sourceDraftId);
  const { versionId } = args.input;
  if (
    !isDraftIdentifier(sourceDraftId) ||
    (versionId !== undefined && !isDraftIdentifier(versionId)) ||
    !isDraftRevision(args.input.draftRevision)
  ) {
    return { success: false, error: "Review the evidence and try again." };
  }

  const rosterStudentId = normalizeRequiredText(args.input.rosterStudentId);

  if (!rosterStudentId) {
    return {
      success: false,
      error: "Choose one student before saving evidence.",
    };
  }

  if (rosterStudentId.length > INPUT_LIMITS.identifier) {
    return {
      success: false,
      error: "This student could not be found in your roster.",
    };
  }

  const evidenceNote = normalizeOptionalText(args.input.evidenceNote);
  const submittedPhotoBytes = args.input.photoBytes;

  if (!evidenceNote && !submittedPhotoBytes) {
    return {
      success: false,
      error: "Add an evidence note or photo before saving evidence.",
    };
  }

  if (evidenceNote && evidenceNote.length > INPUT_LIMITS.evidenceNote) {
    return {
      success: false,
      error: `Evidence note must be ${INPUT_LIMITS.evidenceNote.toLocaleString()} characters or fewer.`,
    };
  }

  const summary = normalizeOptionalText(args.input.summary);
  const photoOnly = Boolean(submittedPhotoBytes) && !evidenceNote;

  if (!photoOnly && !summary) {
    return { success: false, error: "Add a summary before saving evidence." };
  }

  if (summary && summary.length > INPUT_LIMITS.evidenceSummary) {
    return {
      success: false,
      error: `Summary must be ${INPUT_LIMITS.evidenceSummary.toLocaleString()} characters or fewer.`,
    };
  }

  const evidenceType = normalizeOptionalText(args.input.evidenceType);

  if (!photoOnly && !evidenceType) {
    return {
      success: false,
      error: "Choose an evidence type before saving evidence.",
    };
  }

  const savedClassification = evidenceType
    ? getSavedEvidenceClassificationByLabel(evidenceType)
    : undefined;

  if (evidenceType && !savedClassification) {
    return {
      success: false,
      error: "Choose an evidence type from the list before saving evidence.",
    };
  }

  const topic = normalizeOptionalText(args.input.topic);
  const performance = normalizeOptionalText(args.input.performance);

  if (topic && topic.length > INPUT_LIMITS.evidenceField) {
    return {
      success: false,
      error: `Topic must be ${INPUT_LIMITS.evidenceField.toLocaleString()} characters or fewer.`,
    };
  }

  if (performance && performance.length > INPUT_LIMITS.evidenceField) {
    return {
      success: false,
      error: `Performance must be ${INPUT_LIMITS.evidenceField.toLocaleString()} characters or fewer.`,
    };
  }

  if (
    args.input.evidenceDate &&
    args.input.evidenceDate.length > INPUT_LIMITS.evidenceDate
  ) {
    return { success: false, error: "Use a valid evidence date." };
  }

  const behavior = normalizeBoundedList(args.input.behavior, {
    label: "Behavior entries",
    maxItems: INPUT_LIMITS.behaviorItemsPerEvidence,
    maxItemLength: INPUT_LIMITS.behaviorItem,
  });
  if (!behavior.success) {
    return behavior;
  }

  const tags = normalizeBoundedList(args.input.tags, {
    label: "Tags",
    maxItems: INPUT_LIMITS.tagsPerEvidence,
    maxItemLength: INPUT_LIMITS.tag,
  });
  if (!tags.success) {
    return tags;
  }

  const followUps = normalizeBoundedList(args.input.followUpNotes, {
    label: "Follow-up notes",
    maxItems: INPUT_LIMITS.followUpItemsPerEvidence,
    maxItemLength: INPUT_LIMITS.followUpItem,
  });
  if (!followUps.success) {
    return followUps;
  }

  const followUpNotes =
    followUps.values.length > 0 ? followUps.values.join("\n") : undefined;
  if (followUpNotes && followUpNotes.length > INPUT_LIMITS.followUpTotal) {
    return {
      success: false,
      error: `Follow-up notes must total ${INPUT_LIMITS.followUpTotal.toLocaleString()} characters or fewer.`,
    };
  }

  const now = args.now ?? new Date();
  const evidenceDate = normalizeEvidenceDate(
    args.input.evidenceDate,
    args.input.evidenceDateOffsetMinutes,
    args.workspaceCreatedAt,
    now
  );
  if (!evidenceDate) {
    return { success: false, error: "Use a valid evidence date." };
  }

  let photo: ValidatedEvidencePhoto | undefined;
  if (submittedPhotoBytes) {
    const photoResult = await validateAndNormalizeEvidencePhoto(submittedPhotoBytes);
    if (!photoResult.success) {
      return photoResult;
    }
    photo = photoResult.photo;
  }

  const submitted = {
    workspaceId: args.workspaceId,
    rosterStudentId,
    evidenceDate,
    evidenceNote,
    summary,
    evidenceType: savedClassification?.label,
    topic,
    performance,
    behavior:
      behavior.values.length > 0 ? behavior.values.join(", ") : undefined,
    tags: tags.values
      .map((tag) => normalizeTag(tag).toLowerCase())
      .filter(Boolean),
    followUpNeeded: Boolean(followUpNotes),
    followUpNotes,
    sourceDraftId,
    validatedAt: now,
    photo: photo
      ? { create: { ...photo, workspaceId: args.workspaceId } }
      : undefined,
  };
  const draftKey = { workspaceId: args.workspaceId, sourceDraftId };

  // Checked before the student so a retry still succeeds if the student was
  // archived after the first attempt was saved.
  const saved = await database.evidenceRecord.findBySourceDraft(draftKey, versionId);
  if (saved) return resultForSavedDraft(saved, submitted);

  const student = await database.rosterStudent.findFirst({
    where: {
      id: rosterStudentId,
      workspaceId: args.workspaceId,
      archivedAt: null,
    },
    select: {
      id: true,
      workspaceId: true,
      classGroupId: true,
      archivedAt: true,
      classGroup: {
        select: {
          id: true,
          workspaceId: true,
          archivedAt: true,
        },
      },
    },
  });

  if (!student) {
    return {
      success: false,
      error: "This student could not be found in your roster.",
    };
  }

  if (
    !student.classGroupId ||
    !student.classGroup ||
    student.classGroup.id !== student.classGroupId ||
    student.classGroup.workspaceId !== args.workspaceId ||
    student.classGroup.archivedAt !== null
  ) {
    return {
      success: false,
      error: "Assign this student to an active class before saving evidence.",
    };
  }

  try {
    const evidence = await database.evidenceRecord.create({
      data: { ...submitted, classGroupId: student.classGroupId },
      ...(versionId ? { versionId } : {}),
      draftRevision: args.input.draftRevision,
      select: { id: true },
    });

    return {
      success: true,
      evidenceId: evidence.id,
      isFirstWorkspaceEvidence: evidence.isFirstWorkspaceEvidence,
    };
  } catch (error) {
    if (error instanceof ActiveEvidenceOwnerChangedError) {
      return {
        success: false,
        error: "Assign this student to an active class before saving evidence.",
      };
    }

    // The record can exist despite the error: another request saved this draft
    // first, or the commit succeeded and its reply was lost.
    const savedAnyway = await database.evidenceRecord
      .findBySourceDraft(draftKey, versionId)
      .catch(() => null);
    if (savedAnyway) return resultForSavedDraft(savedAnyway, submitted);

    if (error instanceof DraftNotCurrentError) {
      return {
        success: false,
        draft: error.moved,
        error:
          error.moved.status === "changed"
            ? "This draft was changed on another device. Review it again before approving."
            : "This draft is no longer open.",
      };
    }

    captureOperationalError("evidence.save", error);
    return { success: false, error: "Failed to save evidence." };
  }
}
