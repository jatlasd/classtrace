import type { SealedDraft } from "@/lib/drafts/sealed-form";

/**
 * Everything the server is told about an unapproved draft. Adding a field here
 * tells ClassTrace something new about a teacher's unfinished work, so it needs
 * the same decision as the rule in AGENTS.md.
 */

/** Which workspace the page was opened for. The server checks it, never trusts it. */
export const DRAFT_WORKSPACE_HEADER = "x-classtrace-workspace";

/** Counted from the capture. Editing a draft never extends it. */
export const DRAFT_LIFETIME_MS = 7 * 24 * 60 * 60_000;

/** One saved state of an open draft. `Content` is sealed except on a device. */
export type DraftVersion<Content> = {
  id: string;
  revision: number;
  /** Chosen by the device that saved it, so that device can recognize its own save. */
  writeId: string;
  capturedAt: number;
  expiresAt: number;
  content: Content;
};

export type SealedVersion = DraftVersion<SealedDraft>;

/** Why a draft is no longer open. */
export type DraftEnding = "approved" | "discarded" | "expired";

export type EndedDraft = { id: string; as: DraftEnding };

/** The draft is not in the state the device last saw. */
export type DraftMoved<Version> =
  | { status: "changed"; draft: Version }
  | { status: "ended"; as: DraftEnding };

export type SealedListing = {
  /** Which code opens this teacher's drafts. Null until a device makes one. */
  keyId: string | null;
  drafts: SealedVersion[];
  ended: EndedDraft[];
  /** The photo IDs of open drafts whose photo has arrived. */
  photoIds: string[];
};

/** `revision` is the one the device last saw, or 0 for a draft it never confirmed. */
export type SaveDraftRequest<Content> = {
  id: string;
  revision: number;
  writeId: string;
  /** How long ago the capture was made, so a wrong device clock does not matter. */
  ageMs: number;
  content: Content;
};

export type SealedSaveRequest = SaveDraftRequest<SealedDraft> & {
  keyId: string;
  /** Lets the server erase a photo the draft no longer has. */
  photoId: string | null;
};

export type SaveDraftResult<Version> =
  | { status: "saved"; revision: number; expiresAt: number }
  | { status: "rejected"; error: string }
  | DraftMoved<Version>;

export type SealedSaveResult =
  | SaveDraftResult<SealedVersion>
  /** Sealed with a code this teacher's drafts no longer use. */
  | { status: "other_key"; keyId: string | null };

export type DraftPhotoReference = { draftId: string; photoId: string };

export type SavePhotoResult =
  | { status: "saved" }
  | { status: "rejected"; error: string }
  /** The draft ended, or has a different photo now. */
  | { status: "not_wanted" };

export type DiscardDraftRequest = { id: string; revision: number };

/** Names the code that opens a teacher's drafts, if `from` is still current. */
export type ReplaceDraftKeyRequest = {
  from: string | null;
  to: string;
  /** Otherwise nothing changes while a draft still needs `from`. */
  deleteDrafts: boolean;
};

const IDENTIFIER = /^[A-Za-z0-9_-]{1,128}$/;

export function isDraftIdentifier(value: unknown): value is string {
  return typeof value === "string" && IDENTIFIER.test(value);
}

/** Zero means the server has not confirmed the draft yet. */
export function isDraftRevision(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 0 && Number(value) < 2 ** 31;
}
