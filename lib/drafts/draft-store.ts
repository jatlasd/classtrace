import type {
  DeviceDraftStore,
  DraftBase,
  UnsyncedDraft,
} from "@/lib/drafts/device-draft-store";
import {
  createDraftContent,
  sameDraftContent,
  type DraftContent,
  type DraftReviewChanges,
} from "@/lib/drafts/draft-content";
import {
  DRAFT_LIFETIME_MS,
  type DraftEnding,
  type DraftMoved,
  type DraftPhotoReference,
  type SealedVersion,
} from "@/lib/drafts/draft-sync";
import { DraftTransportError } from "@/lib/drafts/draft-transport";
import type {
  ConnectResult,
  DraftConnection,
  DraftVault,
  OpenedListing,
  StartOverOptions,
  StartOverResult,
} from "@/lib/drafts/draft-vault";
import type { DraftPhotoState } from "@/lib/evidence/capture-validation";
import type { PhotoDraft } from "@/lib/evidence/normalize-evidence-photo";

/** `waiting` means the server has not confirmed the latest work and cannot now. */
export type DraftSync = "saved" | "saving" | "waiting";

/** Changes the teacher has not saved. They never leave this device. */
export type DraftEdit = {
  content: DraftContent;
  photoState: DraftPhotoState;
  photo?: PhotoDraft;
  /** The draft changed since this began, so saving it keeps both versions. */
  changedElsewhere: boolean;
};

export type OpenDraft = {
  id: string;
  capturedAt: number;
  expiresAt: number;
  /** The draft as last saved. Approval and sync use only this. */
  content: DraftContent;
  edit: DraftEdit | null;
  photoState: DraftPhotoState;
  photo?: PhotoDraft;
  /** The photo is only in memory, so closing the page would lose it. */
  photoAtRisk: boolean;
  sync: DraftSync;
  /** The rest of the draft is saved, and `sync` is about its photo. */
  isPhotoWaiting: boolean;
  /** Why the server will not take this draft, until something changes. */
  syncError: string;
  isApproving: boolean;
  /** Why the last approval saved nothing, until the teacher acts on it. */
  approvalError: string;
  /** Ended on another device while this one had different work. */
  endedAs: DraftEnding | null;
  /** Counts the times another device's work has changed this draft here. */
  remoteChanges: number;
};

/**
 * What the teacher has started to write and not captured. It stays in this
 * page's memory: until Capture there is no draft to keep or send.
 */
export type UnfinishedCapture = {
  text: string;
  /** The same text as the composer edits it, with its @ and # choices marked. */
  markup: string;
  photo: PhotoDraft | null;
};

export const NOTHING_WRITTEN: UnfinishedCapture = {
  text: "",
  markup: "",
  photo: null,
};

/** One student's copy of a capture, or a photo whose student comes later. */
export type NewDraft = {
  rawNote: string;
  rosterStudentId: string | null;
  photo?: PhotoDraft;
};

export type DraftsSnapshot = {
  /** `unavailable` means the saved list could not be loaded yet. */
  status: "loading" | "ready" | "unavailable";
  drafts: OpenDraft[];
  closed?: boolean;
  showCodeReminder?: boolean;
  /** Made here and never shown, whether or not the reminder was dismissed. */
  isCodeUnseen?: boolean;
  recoveryIncomplete?: boolean;
  /** Whether this browser has the code that opens the teacher's drafts. */
  connection: DraftConnection;
  /** Drafts on the account that this browser cannot open. */
  lockedDrafts: number;
  /** False once this browser has refused to keep unsynced work. */
  keepsUnsyncedWork: boolean;
};

/** Fired just before the snapshot that reflects it. */
export type DraftEvent =
  | { type: "removed"; id: string; reason: DraftEnding; here: boolean }
  /** Ended on another device, but this one still has different work. */
  | { type: "left_behind"; id: string; reason: DraftEnding }
  | { type: "updated"; id: string }
  /** Changed on two devices at once. The work here became its own draft. */
  | { type: "split"; id: string; copyId: string }
  | { type: "restored"; id: string }
  | { type: "approval_failed"; id: string }
  | { type: "other_account" };

/** Which draft the teacher is approving, as the server needs to be told. */
export type ApprovedVersion = {
  /** Shared by every version of one capture, so only one becomes evidence. */
  sourceDraftId: string;
  /** Names this version when it is not the original. */
  versionId?: string;
  draftRevision: number;
  photo?: PhotoDraft;
};

type ApprovalFailure = { success: false; error: string };
type ApprovalResult =
  | { success: true }
  | (ApprovalFailure & {
      draft?: DraftMoved<SealedVersion>;
      /** The capture's other version is evidence, so this one cannot be. */
      otherVersionSaved?: boolean;
    });

type EntryPhoto = {
  id: string;
  state: DraftPhotoState;
  draft?: PhotoDraft;
  /** This browser could not store it, so only this page has it. */
  isUnkept?: boolean;
  /** The server would not take it. Tried again when the list next loads. */
  isRefused?: boolean;
  syncError?: string;
};

type Edit = {
  /** What the teacher was looking at when this began. */
  base: DraftContent;
  content: DraftContent;
  /**
   * A photo that only this edit has. It is stored under its own ID, because
   * the edit can move to a copy. Otherwise `content` names the draft's photo.
   */
  photo?: EntryPhoto;
};

type Entry = {
  id: string;
  capturedAt: number;
  expiresAt: number;
  content: DraftContent;
  edit: Edit | null;
  /** The server's version that `content` starts from. Zero is never confirmed. */
  base: DraftBase;
  /** Saves sent without an answer. The server may still have taken any of them. */
  writeIds: string[];
  lastWrite: { id: string; content: DraftContent } | null;
  endedAs: DraftEnding | null;
  /** Still open on the server, but the capture's other version is evidence. */
  otherVersionSaved: boolean;
  discarding: boolean;
  approving: boolean;
  /** Approved as it was captured, so it is listed as a draft only if that fails. */
  isDirectApproval: boolean;
  approvalError: string;
  syncError: string;
  /** The server did not answer last time, and has not since. */
  unanswered: boolean;
  /** Times sent since the server last answered, so every draft gets a turn. */
  attempts: number;
  request: Promise<void> | null;
  /** The listing clock when the server last confirmed this draft. */
  confirmedAt: number;
  photo: EntryPhoto;
  /** A copy waits for the photo of this draft, which it split from. */
  photoSource?: string;
  /** Replaced here, but the server's version may still name them. */
  oldPhotoIds: Set<string>;
  remoteChanges: number;
  view: OpenDraft | null;
};

const RETRY_DELAYS_MS = [2_000, 5_000, 15_000, 30_000, 60_000];
const MAX_TIMER_MS = 2 ** 31 - 1;
const APPROVAL_ATTEMPTS = 3;
/** Long enough for a slow device to store a photo, short enough to wait through. */
const STORE_WAIT_MS = 2_000;
/** Enough to send a group quickly without filling a weak connection. */
const MAX_SAVES_AT_ONCE = 4;
/**
 * Drafts are listed newest first, and the server times each save separately. A
 * small gap keeps the order the teacher named students in on every device.
 */
const CAPTURE_GAP_MS = 200;
const NO_PHOTO: EntryPhoto = { id: "", state: "none" };

const CHANGED_ELSEWHERE =
  "This draft was just changed on another device. Review it again before approving.";
const PHOTO_MISSING =
  "This draft’s photo is not here yet. Choose it again or continue without it.";
const UNCONFIRMED =
  "We couldn’t confirm this was saved. Check your connection, then approve it again. It won’t be saved twice.";

/**
 * Keeps one page's drafts in step with the teacher's other devices. An edit
 * stays on this device until the teacher saves it. Saved work is kept in this
 * browser until the server confirms it, and is only ever saved over the version
 * it was based on. A browser that
 * does not have the draft code still captures, reviews and approves its own
 * drafts, and syncs them once it is connected.
 */
export class DraftStore {
  readonly #openVault: (device: DeviceDraftStore) => DraftVault;
  readonly #openDevice: () => DeviceDraftStore;
  #device: DeviceDraftStore;
  #vault: DraftVault;
  readonly #entries = new Map<string, Entry>();
  /** By student, or null where the teacher names one while writing. */
  readonly #unfinished = new Map<string | null, UnfinishedCapture>();
  /** Finished here, so an older listing cannot bring them back. */
  readonly #finished = new Set<string>();
  /** Photos the server has, so this browser's copy is not the only one. */
  readonly #syncedPhotos = new Set<string>();
  readonly #listeners = new Set<() => void>();
  readonly #eventListeners = new Set<(event: DraftEvent) => void>();

  #status: DraftsSnapshot["status"] = "loading";
  #connection: DraftConnection = "unknown";
  #lockedDrafts = 0;
  /** The last list covers every draft here, so one it left out is gone. */
  #isListingCurrent = false;
  readonly #unkept = new Set<string>();
  /** Writes this browser has not answered yet, by draft or photo ID. */
  readonly #storing = new Map<string, Promise<boolean>>();
  #snapshot: DraftsSnapshot | null = null;
  #refreshing: Promise<void> | null = null;
  #movingPhoto: Promise<void> | null = null;
  #refreshedAt = 0;
  /** Advances with each listing and confirmation, to tell which came first. */
  #clock = 0;
  #failures = 0;
  #retryAt = 0;
  #syncTimer: ReturnType<typeof setTimeout> | undefined;
  #expiryTimer: ReturnType<typeof setTimeout> | undefined;
  #isClosed = false;

  constructor(
    openVault: (device: DeviceDraftStore) => DraftVault,
    openDevice: () => DeviceDraftStore
  ) {
    this.#openVault = openVault;
    this.#openDevice = openDevice;
    this.#device = openDevice();
    this.#vault = openVault(this.#device);
  }

  // Reading

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  onEvent(listener: (event: DraftEvent) => void): () => void {
    this.#eventListeners.add(listener);
    return () => this.#eventListeners.delete(listener);
  }

  getSnapshot = (): DraftsSnapshot => {
    if (this.#snapshot) return this.#snapshot;
    const { held } = this.#vault;
    const isCodeUnseen = this.#connection === "connected" && Boolean(held?.isNew);
    this.#snapshot = {
      status: this.#status,
      closed: this.#isClosed,
      showCodeReminder: isCodeUnseen && !held?.isReminderDismissed,
      isCodeUnseen,
      connection: this.#connection,
      lockedDrafts: this.#lockedDrafts,
      keepsUnsyncedWork: this.#unkept.size === 0,
      recoveryIncomplete: this.#device.recoveryIncomplete,
      drafts: [...this.#entries.values()]
        .filter((entry) => !entry.discarding && !entry.isDirectApproval)
        .sort((first, second) => second.capturedAt - first.capturedAt)
        .map((entry) => (entry.view ??= this.#describe(entry))),
    };
    return this.#snapshot;
  };

  /** The code to type on another device, if this one has the current one. */
  get code(): string | null {
    return !this.#isClosed && this.#connection === "connected"
      ? (this.#vault.held?.code ?? null)
      : null;
  }

  /** Work that signing out now would lose. */
  get atRisk(): {
    captures: number;
    drafts: number;
    photos: number;
    /** Photos this browser could not store, which closing the page loses. */
    unkeptPhotos: number;
    /** Drafts this browser is still storing, which closing the page may lose. */
    storing: number;
    lockedOut: number;
  } {
    const entries = [...this.#entries.values()];
    const mayBeOnlyCode = this.#connection === "connected";
    return {
      captures: [...this.#unfinished.values()].filter(
        ({ text, photo }) => text.trim() || photo
      ).length,
      lockedOut: mayBeOnlyCode
        ? entries.filter((entry) => !entry.discarding && !isUnsynced(entry)).length
        : 0,
      drafts: entries.filter((entry) => entry.edit || isUnsynced(entry)).length,
      photos: entries.filter(
        (entry) => !entry.discarding && this.#isPhotoOnlyHere(entry)
      ).length,
      unkeptPhotos: entries.filter(
        (entry) => !entry.discarding && this.#isPhotoUnkept(entry)
      ).length,
      storing: entries.filter(
        (entry) => !entry.discarding && this.#isStoring(entry)
      ).length,
    };
  }

  // The teacher's work

  /** Kept here so that moving around ClassTrace does not lose it. */
  unfinishedCapture(studentId: string | null): UnfinishedCapture {
    return this.#unfinished.get(studentId) ?? NOTHING_WRITTEN;
  }

  changeUnfinishedCapture(
    studentId: string | null,
    changes: Partial<UnfinishedCapture>
  ): void {
    if (this.#isClosed) return;
    const next = { ...this.unfinishedCapture(studentId), ...changes };
    if (next.text || next.photo) this.#unfinished.set(studentId, next);
    else this.#unfinished.delete(studentId);
    // No draft changed, so the snapshot stands and only a composer redraws.
    for (const listener of this.#listeners) listener();
  }

  capture(draft: NewDraft): string {
    return this.captureAll([draft])[0];
  }

  /**
   * Starts one draft for each student in a capture. Each has its own ID,
   * encryption and photo copy, and nothing in a draft says there are others.
   */
  captureAll(drafts: NewDraft[]): string[] {
    if (this.#isClosed) throw new Error("Draft session closed.");
    const now = Date.now();
    const entries = drafts.map((draft, index) =>
      this.#begin(draft, now, now - index * CAPTURE_GAP_MS)
    );
    for (const entry of entries) this.#changed(entry);
    return entries.map(({ id }) => id);
  }

  /**
   * Approves a capture as it was written, without sending a draft first. This
   * browser stores it before it is sent, and keeps it until the save is
   * confirmed. If that fails, it becomes an ordinary draft that says why, so the
   * teacher never has to write it again.
   */
  approveCapture<Result extends ApprovalResult>(
    draft: NewDraft,
    submit: (content: DraftContent, approved: ApprovedVersion) => Promise<Result>
  ): { id: string; result: Promise<Result | ApprovalFailure> } {
    if (this.#isClosed) throw new Error("Draft session closed.");
    const now = Date.now();
    const entry = this.#begin(draft, now, now);
    entry.isDirectApproval = true;
    this.#store(entry);
    const { id, content } = entry;
    return {
      id,
      result: this.approve(id, content, (approved) => submit(content, approved)),
    };
  }

  /** Changes a draft here only, until the teacher saves or cancels. */
  edit(id: string, changes: DraftReviewChanges): void {
    this.#changeEdit(id, (edit) => ({
      ...edit,
      content: { ...edit.content, ...changes },
    }));
  }

  /** Replaces the photo, or removes it with null, as part of the same edit. */
  editPhoto(id: string, draft: PhotoDraft | null): void {
    this.#changeEdit(id, (edit, entry) => {
      const photo = draft ? this.#keepPhoto(entry, draft) : undefined;
      return {
        ...edit,
        photo,
        content: { ...edit.content, photoId: photo?.id ?? null },
      };
    });
  }

  cancelEdit(id: string): void {
    const entry = this.#entries.get(id);
    if (!entry?.edit) return;
    this.#setEdit(entry, null);
    this.#store(entry);
    this.#publish();
  }

  /** Saves every change in the edit as one version. */
  saveEdit(id: string): void {
    const entry = this.#entries.get(id);
    if (!entry?.edit || entry.approving || entry.endedAs) return;
    const { base, content, photo } = entry.edit;
    if (photo && !photo.draft) return;

    if (sameDraftContent(base, entry.content)) {
      this.#setEdit(entry, null);
      this.#setContent(entry, photo ? { ...content, photoId: null } : content);
      if (photo?.draft) this.#attach(entry, photo.draft);
      this.#changed(entry);
      return;
    }
    const copy = this.#copy(
      entry,
      { ...content, versionOf: captureIdOf(entry) },
      { photo: photo?.draft }
    );
    this.#setEdit(entry, null);
    this.#store(entry);
    this.#emit({ type: "split", id, copyId: copy.id });
    this.#changed(copy);
  }

  discard(id: string): void {
    const entry = this.#entries.get(id);
    if (!entry || entry.approving) return;
    this.#setEdit(entry, null);
    const reachedServer = entry.base.revision > 0 || entry.writeIds.length > 0;
    if (entry.endedAs || !reachedServer) {
      this.#finish(entry, "discarded", true);
      return;
    }
    entry.discarding = true;
    this.#emit({ type: "removed", id, reason: "discarded", here: true });
    this.#changed(entry);
  }

  /**
   * Starts a separate draft from work that can no longer be approved as this
   * one, including any unsaved edit the teacher is looking at.
   */
  keepAsNew(id: string): string | null {
    const entry = this.#entries.get(id);
    if (!entry || (!entry.endedAs && !entry.otherVersionSaved)) return null;
    const { content, photo = entry.photo } = entry.edit ?? entry;
    const copy = this.#copy(
      entry,
      {
        ...content,
        // Nothing can send a photo for a draft that has ended.
        photoId: photo.state === "elsewhere" ? null : content.photoId,
        versionOf: null,
      },
      { photo: entry.edit?.photo?.draft }
    );
    this.discard(id);
    this.#changed(copy);
    return copy.id;
  }

  /**
   * Submits exactly the content the teacher reviewed, against the version it
   * came from. If either moved, nothing is saved and the teacher looks again.
   * The draft keeps the reason, so it is still there if they have moved on.
   */
  async approve<Result extends ApprovalResult>(
    id: string,
    reviewed: DraftContent,
    submit: (approved: ApprovedVersion) => Promise<Result>
  ): Promise<Result | ApprovalFailure> {
    const entry = this.#entries.get(id);
    if (!entry || entry.approving) {
      return { success: false, error: "This draft is no longer open." };
    }
    if (entry.edit) {
      return { success: false, error: "Save or cancel your changes first." };
    }
    // Approval erases the sealed photo, which may be the only one left.
    if (entry.content.photoId && !entry.photo.draft) {
      return { success: false, error: PHOTO_MISSING };
    }

    entry.approving = true;
    entry.approvalError = "";
    this.#touch(entry);
    this.#publish();
    let result: Result | ApprovalFailure;
    try {
      result = await this.#submit(entry, reviewed, submit);
    } catch {
      // It may have reached the server. Retrying reuses the draft ID.
      result = { success: false, error: UNCONFIRMED };
    }
    entry.approving = false;
    entry.isDirectApproval = false;
    if (this.#entries.get(id) === entry) {
      if (!result.success) {
        entry.approvalError = result.error;
        this.#emit({ type: "approval_failed", id });
      }
      this.#changed(entry);
    }
    return result;
  }

  async #submit<Result extends ApprovalResult>(
    entry: Entry,
    reviewed: DraftContent,
    submit: (approved: ApprovedVersion) => Promise<Result>
  ): Promise<Result | ApprovalFailure> {
    await Promise.all([entry.request, this.#whenStored(entry)]);
    for (let attempt = 0; attempt < APPROVAL_ATTEMPTS; attempt += 1) {
      if (
        this.#entries.get(entry.id) !== entry ||
        entry.endedAs ||
        !sameDraftContent(entry.content, reviewed)
      ) {
        break;
      }

      const result = await submit({
        sourceDraftId: captureIdOf(entry),
        versionId: entry.content.versionOf ? entry.id : undefined,
        draftRevision: entry.base.revision,
        photo: entry.photo.draft,
      });
      if (result.success) {
        this.#finish(entry, "approved", true);
        return result;
      }
      entry.otherVersionSaved = Boolean(result.otherVersionSaved);
      if (!result.draft) return result;

      if (result.draft.status === "ended") {
        this.#setEnded(entry, result.draft.as);
        return result;
      }
      const theirs = await this.#vault.open(result.draft.draft);
      if (!theirs) return result;
      this.#receive(entry, theirs);
    }
    return { success: false, error: CHANGED_ELSEWHERE };
  }

  /**
   * Deletes the drafts that match, such as those about a student who has just
   * been deleted. The server cannot tell which ones they are.
   */
  discardMatching(matches: (content: DraftContent) => boolean): void {
    for (const [rosterStudentId, { text }] of [...this.#unfinished]) {
      const content = createDraftContent({
        rawNote: text,
        capturedAt: Date.now(),
        rosterStudentId,
        photoId: null,
      });
      if (matches(content)) {
        this.changeUnfinishedCapture(rosterStudentId, NOTHING_WRITTEN);
      }
    }
    for (const entry of [...this.#entries.values()]) {
      if (entry.discarding) continue;
      if (matches(entry.content)) this.discard(entry.id);
      else if (entry.edit && matches(entry.edit.content)) this.cancelEdit(entry.id);
    }
  }

  // Connecting this browser

  /** Uses the code from another device, then loads that device's drafts. */
  async connect(typed: string): Promise<ConnectResult> {
    if (this.#isClosed) return "wrong";
    const result = await this.#vault.connect(typed);
    if (result === "connected") await this.#reconnect();
    return result;
  }

  /** Makes a new code when nobody has the old one. */
  async startOver(options: StartOverOptions): Promise<StartOverResult> {
    if (this.#isClosed) return "no_room";
    const result = await this.#vault.startOver(options);
    if (result !== "no_room") await this.#reconnect();
    return result;
  }

  markCodeShown(): void {
    this.#vault.markCodeShown();
    this.#publish();
  }

  /** Not the same as seeing the code, so signing out still warns about it. */
  dismissCodeReminder(): void {
    this.#vault.dismissCodeReminder();
    this.#publish();
  }

  /** Whether signing out can be finished, checked before anything is erased. */
  isServerReachable(): Promise<boolean> {
    return this.#vault.isServerReachable();
  }

  async #reconnect(): Promise<void> {
    this.#noteConnection();
    this.#publish();
    // A list that began before the code arrived could not open anything.
    await this.#refreshing;
    await this.refresh();
  }

  /** Where each draft can go depends on the connection, so all are redrawn. */
  #noteConnection(): void {
    if (this.#isClosed || this.#connection === this.#vault.connection) return;
    this.#connection = this.#vault.connection;
    for (const entry of this.#entries.values()) this.#touch(entry);
    this.#snapshot = null;
  }

  // Staying in step

  /** Begins, or begins again after `close`, such as when signing out failed. */
  start(): Promise<void> {
    if (this.#isClosed) {
      this.#isClosed = false;
      this.#status = "loading";
      this.#device = this.#openDevice();
      this.#vault = this.#openVault(this.#device);
    }
    return this.refresh();
  }

  /** Loads other devices' work, and anything a closed page left here. */
  refresh(): Promise<void> {
    if (this.#isClosed) return Promise.resolve();
    const vault = this.#vault;
    this.#refreshing ??= this.#refresh().finally(() => {
      if (vault !== this.#vault) return;
      this.#refreshing = null;
      this.#schedule();
    });
    return this.#refreshing;
  }

  refreshIfOlderThan(ageMs: number): void {
    if (Date.now() - this.#refreshedAt > ageMs) void this.refresh();
  }

  /** Sends waiting work now, for a page that may be about to close. */
  saveBeforeHiding(): void {
    for (const entry of this.#entries.values()) {
      if (this.#canSend(entry)) void this.#send(entry, true);
    }
  }

  /** Resolves once everything is confirmed, or when time runs out. */
  async flush(timeoutMs: number): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    const timeUp = new Promise<void>((resolve) => setTimeout(resolve, timeoutMs));
    while (!this.#isClosed && Date.now() < deadline) {
      // There may be little time, and the page is not busy with anything else.
      this.#sendWaiting(Infinity);
      const requests = [...this.#entries.values()].flatMap(
        ({ request }) => request ?? []
      );
      const hasPhotoToSave = [...this.#entries.values()].some((entry) =>
        this.#canSavePhoto(entry)
      );
      if (hasPhotoToSave && (this.#movingPhoto || this.#nextPhoto())) {
        requests.push(this.#movePhoto());
      }
      const failures = this.#failures;
      if (requests.length === 0) return;
      await Promise.race([Promise.all(requests), timeUp]);
      if (this.#failures > failures) return;
    }
  }

  /** Stops syncing and forgets everything here, synced or not. */
  async close(): Promise<void> {
    this.#isClosed = true;
    clearTimeout(this.#syncTimer);
    clearTimeout(this.#expiryTimer);
    this.#entries.clear();
    this.#unfinished.clear();
    this.#unkept.clear();
    this.#storing.clear();
    this.#syncedPhotos.clear();
    this.#finished.clear();
    this.#connection = "unknown";
    this.#lockedDrafts = 0;
    this.#isListingCurrent = false;
    this.#status = "loading";
    // Detach the vault, including any pending key derivation, synchronously.
    this.#vault = this.#openVault(this.#device);
    this.#refreshing = null;
    this.#movingPhoto = null;
    this.#publish();
    await this.#device.close();
  }

  async #refresh(): Promise<void> {
    this.#refreshedAt = Date.now();
    this.#isListingCurrent = false;
    const vault = this.#vault;
    await vault.loadCode();
    if (this.#isClosed || vault !== this.#vault) return;
    this.#noteConnection();
    this.#schedule();
    const pending = await this.#device.claim();
    if (this.#isClosed || vault !== this.#vault) return;
    for (const work of pending) this.#resume(work);
    this.#publish();

    const startedAt = ++this.#clock;
    const failuresBefore = this.#failures;
    let listing: OpenedListing;
    try {
      listing = await vault.list();
    } catch (error) {
      if (this.#isClosed || vault !== this.#vault) return;
      this.#noteConnection();
      this.#handleFailure(error, failuresBefore);
      for (const entry of this.#entries.values()) {
        if (entry.request) continue;
        entry.unanswered = true;
        this.#touch(entry);
      }
      if (this.#status === "loading") this.#status = "unavailable";
      this.#publish();
      return;
    }
    if (this.#isClosed || vault !== this.#vault) return;

    this.#refreshedAt = Date.now();
    this.#handleSuccess();
    this.#status = "ready";
    this.#lockedDrafts = listing.locked;
    const arrived = new Set(listing.photoIds.filter((id) => !this.#syncedPhotos.has(id)));
    for (const photoId of arrived) this.#syncedPhotos.add(photoId);
    this.#noteConnection();
    this.#receiveListing(listing, startedAt);
    for (const entry of this.#entries.values()) {
      if (arrived.has(entry.photo.id)) this.#store(entry);
      if (!entry.syncError && !entry.photo.id) continue;
      // Whatever the server refused may be fine now, such as a full list.
      entry.syncError = "";
      if (entry.photo.isRefused) {
        entry.photo = { ...entry.photo, isRefused: false, syncError: "" };
      }
      this.#touch(entry);
    }
    this.#isListingCurrent = true;
    for (const entry of [...this.#entries.values()]) this.#dropLostPhoto(entry);
    this.#publish();
    const retained = new Set([...this.#entries.values()].map((entry) => entry.photoSource ?? entry.id));
    await this.#device.sweep(listing.ended.map(({ id }) => id).filter((id) => !retained.has(id)));
  }

  /**
   * Another device can remove a photo, or end its draft, before a copy here has
   * received it. Nothing can send it after that, so the copy goes on without it.
   */
  #dropLostPhoto(entry: Entry): void {
    if (!entry.photoSource || entry.photo.state !== "elsewhere") return;
    // A draft this browser cannot open may still have the photo.
    if (!this.#isListingCurrent || this.#lockedDrafts > 0) return;
    const source = this.#entries.get(entry.photoSource);
    if (source?.base.content.photoId === entry.photo.id && !source.endedAs) return;
    this.#renamePhoto(entry, null);
    this.#changed(entry);
  }

  #receiveListing(
    { drafts, ended, locked }: OpenedListing,
    startedAt: number
  ): void {
    const listed = new Set<string>();
    for (const draft of drafts) {
      listed.add(draft.id);
      const entry = this.#entries.get(draft.id);
      if (entry) {
        if (!entry.approving) this.#receive(entry, draft);
      } else if (!this.#finished.has(draft.id)) {
        this.#add({ ...draft, base: draft });
      }
    }
    for (const { id, as } of ended) {
      listed.add(id);
      const entry = this.#entries.get(id);
      if (entry && !entry.approving) this.#receiveEnding(entry, as);
    }
    for (const entry of [...this.#entries.values()]) {
      const wasConfirmed =
        entry.base.revision > 0 && entry.confirmedAt < startedAt;
      // With drafts this browser cannot open, one it knows may be among them.
      if (
        wasConfirmed &&
        locked === 0 &&
        !listed.has(entry.id) &&
        !entry.approving
      ) {
        this.#receiveEnding(entry, "expired");
      }
    }
  }

  /** Takes the server's current version of a draft this page has open. */
  #receive(entry: Entry, theirs: DraftBase & { expiresAt: number }): void {
    if (theirs.revision <= entry.base.revision) return;

    const isOwnSave = entry.writeIds.includes(theirs.writeId);
    const mine = entry.content;
    if (isOwnSave || sameDraftContent(mine, theirs.content)) {
      this.#confirm(entry, theirs, theirs.expiresAt);
      return;
    }

    let copy: Entry | null = null;
    if (entry.discarding) {
      // Someone kept working on it elsewhere, so that work wins.
      entry.discarding = false;
      this.#emit({ type: "restored", id: entry.id });
    } else if (
      sameDraftContent(mine, entry.base.content) &&
      (mine.photoId === theirs.content.photoId || !this.#hasPendingPhoto(entry))
    ) {
      this.#emit({ type: "updated", id: entry.id });
    } else {
      copy = this.#copy(entry, { ...mine, versionOf: captureIdOf(entry) });
      if (entry.edit) this.#moveEdit(entry.edit, mine, copy);
      entry.edit = null;
      this.#emit({ type: "split", id: entry.id, copyId: copy.id });
    }
    entry.remoteChanges += 1;
    this.#setContent(entry, theirs.content);
    this.#confirm(entry, theirs, theirs.expiresAt);
    if (copy) this.#changed(copy);
  }

  #receiveEnding(entry: Entry, as: DraftEnding): void {
    // The teacher is already deciding what to do with the work here.
    if (entry.endedAs) return;
    // An ending identifies no particular approval attempt. Only the submit
    // response can confirm that the server saved our exact reviewed fields.
    if (!entry.discarding && this.#needsRecovery(entry)) {
      this.#setEnded(entry, as);
    } else {
      this.#finish(entry, as, entry.discarding);
    }
  }

  #setEnded(entry: Entry, as: DraftEnding): void {
    entry.endedAs = as;
    this.#touch(entry);
    this.#emit({ type: "left_behind", id: entry.id, reason: as });
  }

  #confirm(entry: Entry, confirmed: DraftBase, expiresAt: number): void {
    const { revision, writeId, content } = confirmed;
    if (revision < entry.base.revision) return;
    entry.base = { revision, writeId, content };
    entry.expiresAt = expiresAt;
    entry.writeIds = [];
    entry.lastWrite = null;
    entry.confirmedAt = ++this.#clock;
    this.#releaseOldPhotos(entry);
    this.#touch(entry);
    this.#store(entry);
  }

  #canSend(entry: Entry): boolean {
    const hasCode =
      this.#connection === "connected" || this.#connection === "unset";
    return (
      !this.#isClosed &&
      // Deleting names a draft without its content, so it needs no code.
      (hasCode || entry.discarding) &&
      !entry.request &&
      !entry.approving &&
      !entry.endedAs &&
      !entry.syncError &&
      !entry.photoSource &&
      isUnsynced(entry)
    );
  }

  #hasRoomToSend(most = MAX_SAVES_AT_ONCE): boolean {
    let sending = 0;
    for (const { request } of this.#entries.values()) if (request) sending += 1;
    return sending < most;
  }

  #sendWaiting(most?: number): void {
    const waiting = [...this.#entries.values()]
      .filter((entry) => this.#canSend(entry))
      .sort((first, second) => first.attempts - second.attempts);
    for (const entry of waiting) {
      if (!this.#hasRoomToSend(most)) return;
      void this.#send(entry);
    }
  }

  #send(entry: Entry, keepalive = false): Promise<void> {
    const failuresBefore = this.#failures;
    entry.attempts += 1;
    const request = (
      entry.discarding ? this.#sendDiscard(entry) : this.#sendSave(entry, keepalive)
    )
      .then(() => {
        entry.unanswered = false;
        entry.attempts = 0;
        this.#handleSuccess();
      })
      .catch((error: unknown) =>
        this.#handleFailure(error, failuresBefore, entry)
      )
      .finally(() => {
        entry.request = null;
        this.#noteConnection();
        this.#touch(entry);
        this.#publish();
        this.#schedule();
      });
    entry.request = request;
    this.#touch(entry);
    this.#publish();
    return request;
  }

  async #sendSave(entry: Entry, keepalive: boolean): Promise<void> {
    const { content } = entry;
    // The same content keeps its write ID, so the server sees one save.
    if (!entry.lastWrite || !sameDraftContent(entry.lastWrite.content, content)) {
      entry.lastWrite = { id: crypto.randomUUID(), content };
      entry.writeIds.push(entry.lastWrite.id);
      this.#store(entry);
    }
    const writeId = entry.lastWrite.id;
    const result = await this.#vault.save(
      {
        id: entry.id,
        revision: entry.base.revision,
        writeId,
        ageMs: Date.now() - entry.capturedAt,
        content,
      },
      { keepalive }
    );
    if (this.#entries.get(entry.id) !== entry) return;
    switch (result.status) {
      case "saved":
        this.#confirm(
          entry,
          { revision: result.revision, writeId, content },
          result.expiresAt
        );
        return;
      case "changed":
        this.#receive(entry, result.draft);
        return;
      case "ended":
        this.#receiveEnding(entry, result.as);
        return;
      case "rejected":
        entry.syncError = result.error;
        return;
      case "needs_code":
      // It waits here until the teacher connects this browser.
    }
  }

  async #sendDiscard(entry: Entry): Promise<void> {
    const { id } = entry;
    const result = await this.#vault.discard({
      id,
      revision: entry.base.revision,
    });
    if (this.#entries.get(id) !== entry) return;
    if (result.status === "ended") this.#finish(entry, "discarded", true);
    else this.#receive(entry, result.draft);
  }

  #handleSuccess(): void {
    this.#failures = 0;
    this.#retryAt = 0;
  }

  /** Requests that were out together and failed together are one failure. */
  #handleFailure(error: unknown, failuresBefore: number, entry?: Entry): void {
    const kind = error instanceof DraftTransportError ? error.kind : "unreachable";
    if (kind === "other_account") {
      void this.close();
      this.#emit({ type: "other_account" });
      return;
    }
    if (kind === "refused" && entry) {
      entry.syncError = "This draft could not be synced.";
      return;
    }
    if (entry) entry.unanswered = true;
    if (this.#failures > failuresBefore) return;
    // Drafts that were waiting for a turn are now waiting for the server.
    for (const other of this.#entries.values()) {
      if (other.request || !isUnsynced(other)) continue;
      other.unanswered = true;
      this.#touch(other);
    }
    const delay =
      RETRY_DELAYS_MS[Math.min(this.#failures, RETRY_DELAYS_MS.length - 1)];
    this.#failures += 1;
    this.#retryAt = Date.now() + delay;
  }

  /** One timer covers the next save, retry or reload of the list. */
  #schedule(): void {
    clearTimeout(this.#syncTimer);
    if (this.#isClosed) return;

    // Without room there is nothing to time: a save that finishes comes here.
    const isDue =
      (this.#hasRoomToSend() &&
        [...this.#entries.values()].some((entry) => this.#canSend(entry))) ||
      (this.#status === "unavailable" && !this.#refreshing) ||
      (!this.#movingPhoto && this.#nextPhoto());
    if (!isDue) return;

    this.#syncTimer = setTimeout(
      () => this.#syncDue(),
      Math.max(0, this.#retryAt - Date.now())
    );
  }

  #syncDue(): void {
    if (this.#status === "unavailable") void this.refresh();
    this.#sendWaiting();
    if (this.#nextPhoto()) void this.#movePhoto();
    this.#schedule();
  }

  // Photos

  #hasPendingPhoto({ photo }: Entry): boolean {
    return (photo.state === "loading" || photo.state === "ready") &&
      !this.#syncedPhotos.has(photo.id);
  }

  #needsRecovery(entry: Entry): boolean {
    return (
      entry.edit !== null || isUnsynced(entry) || this.#hasPendingPhoto(entry)
    );
  }

  #isPhotoOnlyHere({ photo }: Entry): boolean {
    return photo.state === "ready" && !this.#syncedPhotos.has(photo.id);
  }

  #isPhotoUnkept(entry: Entry): boolean {
    return (
      (Boolean(entry.photo.isUnkept) && this.#isPhotoOnlyHere(entry)) ||
      Boolean(entry.edit?.photo?.isUnkept)
    );
  }

  /** The draft's text goes first, so the server knows which photo to expect. */
  #canSavePhoto(entry: Entry): boolean {
    return (
      this.#canMovePhoto(entry) &&
      entry.base.revision > 0 &&
      entry.base.content.photoId === entry.photo.id &&
      this.#isPhotoOnlyHere(entry)
    );
  }

  #canLoadPhoto(entry: Entry): boolean {
    return (
      this.#canMovePhoto(entry) &&
      entry.photo.state === "elsewhere" &&
      this.#syncedPhotos.has(entry.photo.id)
    );
  }

  #canMovePhoto(entry: Entry): boolean {
    return (
      !this.#isClosed &&
      this.#connection === "connected" &&
      !entry.photo.isRefused &&
      !entry.approving &&
      !entry.discarding &&
      !entry.endedAs
    );
  }

  /** Photos taken here go first. The newest draft is the likeliest to be next. */
  #nextPhoto(): Entry | undefined {
    // New text goes first, but text that has already failed holds nothing up.
    for (const { request, attempts } of this.#entries.values()) {
      if (request && attempts === 1) return;
    }
    const newestFirst = [...this.#entries.values()].sort(
      (first, second) => second.capturedAt - first.capturedAt
    );
    return (
      newestFirst.find((entry) => this.#canSavePhoto(entry)) ??
      newestFirst.find((entry) => this.#canLoadPhoto(entry))
    );
  }

  /** One photo at a time, so photos never hold up the teacher's text. */
  #movePhoto(): Promise<void> {
    this.#movingPhoto ??= this.#moveNextPhoto().finally(() => {
      this.#movingPhoto = null;
      this.#schedule();
    });
    return this.#movingPhoto;
  }

  async #moveNextPhoto(): Promise<void> {
    const entry = this.#nextPhoto();
    if (!entry) return;
    const { photo } = entry;
    const failuresBefore = this.#failures;
    const reference = { draftId: entry.photoSource ?? entry.id, photoId: photo.id };
    let moved = photo;
    try {
      moved = photo.draft
        ? await this.#savePhoto(reference, photo, photo.draft)
        : await this.#loadSyncedPhoto(reference, entry.expiresAt);
      this.#handleSuccess();
    } catch (error) {
      if (error instanceof DraftTransportError && error.kind !== "refused") {
        this.#handleFailure(error, failuresBefore);
      } else {
        const syncError = "This photo could not be synced.";
        moved = { ...photo, isRefused: true, syncError };
      }
    }
    if (this.#entries.get(entry.id) !== entry || entry.photo !== photo) return;
    if (entry.photoSource && moved.draft) {
      this.#attach(entry, moved.draft);
      this.#changed(entry);
      return;
    }
    entry.photo = moved;
    if (moved.draft) this.#store(entry);
    this.#touch(entry);
    this.#publish();
  }

  async #savePhoto(
    reference: DraftPhotoReference,
    photo: EntryPhoto,
    draft: PhotoDraft
  ): Promise<EntryPhoto> {
    const result = await this.#vault.savePhoto(reference, draft);
    if (result.status === "saved") {
      this.#syncedPhotos.add(reference.photoId);
      return photo;
    }
    const syncError = result.status === "rejected" ? result.error : "";
    return { ...photo, isRefused: true, syncError };
  }

  async #loadSyncedPhoto(
    reference: DraftPhotoReference,
    expiresAt: number
  ): Promise<EntryPhoto> {
    const id = reference.photoId;
    const vault = this.#vault;
    const draft = await vault.loadPhoto(reference);
    if (vault !== this.#vault) return { id, state: "elsewhere" };
    if (!draft) {
      // Asked for again only if the next list still offers it.
      this.#syncedPhotos.delete(id);
      return { id, state: "elsewhere" };
    }
    void this.#device.savePhoto({ ...reference, expiresAt }, draft);
    return { id, state: "ready", draft };
  }

  // Entries

  #begin(
    { rawNote, rosterStudentId, photo }: NewDraft,
    writtenAt: number,
    capturedAt: number
  ): Entry {
    const content = createDraftContent({
      rawNote,
      capturedAt: writtenAt,
      rosterStudentId,
      photoId: null,
    });
    const entry = this.#add({
      id: crypto.randomUUID(),
      capturedAt,
      expiresAt: capturedAt + DRAFT_LIFETIME_MS,
      content,
      base: { revision: 0, writeId: "", content },
    });
    if (photo) this.#attach(entry, photo);
    return entry;
  }

  #add(
    draft: Pick<Entry, "id" | "capturedAt" | "expiresAt" | "content" | "base" | "photoSource">
  ): Entry {
    const entry: Entry = {
      id: draft.id,
      capturedAt: draft.capturedAt,
      expiresAt: draft.expiresAt,
      content: draft.content,
      edit: null,
      base: draft.base,
      writeIds: [],
      lastWrite: null,
      endedAs: null,
      otherVersionSaved: false,
      discarding: false,
      approving: false,
      isDirectApproval: false,
      approvalError: "",
      syncError: "",
      unanswered: false,
      attempts: 0,
      request: null,
      confirmedAt: this.#clock,
      photo: NO_PHOTO,
      photoSource: draft.photoSource,
      oldPhotoIds: new Set(),
      remoteChanges: 0,
      view: null,
    };
    this.#entries.set(entry.id, entry);
    this.#loadPhoto(entry);
    this.#touch(entry);
    return entry;
  }

  /** Starts another draft of the same capture. It lasts no longer than the first. */
  #copy(
    entry: Entry,
    version: DraftContent,
    {
      source = entry.photoSource ?? entry.id,
      photo = entry.photo.id === version.photoId ? entry.photo.draft : undefined,
    }: { source?: string; photo?: PhotoDraft } = {}
  ): Entry {
    const { capturedAt } = entry;
    const ready = version.photoId ? photo : undefined;
    // Until the bytes arrive, retain the original authenticated reference
    // locally. A different draft needs its own photo ID and encryption.
    const content = ready ? { ...version, photoId: null } : version;
    const copy = this.#add({
      id: crypto.randomUUID(),
      capturedAt,
      expiresAt: entry.expiresAt,
      content,
      photoSource: content.photoId ? source : undefined,
      base: { revision: 0, writeId: "", content },
    });
    if (ready) this.#attach(copy, ready);
    return copy;
  }

  /** Continues work that another page on this device left behind. */
  #resume(work: UnsyncedDraft): void {
    if (work.expiresAt <= Date.now()) return;
    const open = this.#entries.get(work.id);
    if (open && isUnsynced(open)) {
      open.writeIds.push(...work.writeIds);
      if (work.discarding || sameDraftContent(work.content, open.content)) {
        this.#resumeEdit(open, work);
      } else {
        // Two pages changed the same draft, so the work of both is kept.
        this.#resumeEdit(this.#splitResumed(open, work), work);
      }
      this.#store(open);
      return;
    }

    const entry = open ?? this.#add(work);
    const { base, expiresAt } = entry;
    entry.base = work.base;
    entry.writeIds = [...work.writeIds];
    entry.discarding = work.discarding;
    entry.content = work.content;
    entry.photoSource = work.photoSource;
    this.#resumeEdit(entry, work);
    this.#receive(entry, { ...base, expiresAt });
    this.#loadPhoto(entry);
    this.#touch(entry);
    this.#store(entry);
  }

  #splitResumed(open: Entry, work: UnsyncedDraft): Entry {
    const { id, content, photoSource } = work;
    const copy = this.#copy(
      open,
      { ...content, versionOf: captureIdOf(work) },
      { source: photoSource ?? id }
    );
    this.#emit({ type: "split", id, copyId: copy.id });
    this.#changed(copy);
    return copy;
  }

  /** Two pages can each have an edit to one draft, so the second gets a copy. */
  #resumeEdit(entry: Entry, work: UnsyncedDraft): void {
    if (!work.edit || entry.discarding) return;
    const { photoId } = work.edit.content;
    const edit: Edit =
      photoId && photoId !== work.content.photoId
        ? { ...work.edit, photo: { id: photoId, state: "loading" } }
        : work.edit;
    if (entry.edit && sameDraftContent(entry.edit.content, edit.content)) return;
    const holder =
      entry.edit || entry.endedAs ? this.#splitResumed(entry, work) : entry;
    this.#moveEdit(edit, work.content, holder);
    this.#store(holder);
  }

  #changed(entry: Entry): void {
    entry.syncError = "";
    this.#touch(entry);
    this.#store(entry);
    this.#publish();
    if (this.#hasRoomToSend() && this.#canSend(entry)) void this.#send(entry);
    this.#schedule();
  }

  #setContent(entry: Entry, content: DraftContent): void {
    const { edit } = entry;
    const previousPhotoId = entry.content.photoId;
    entry.content = content;
    if (content.photoId !== previousPhotoId) {
      if (edit && previousPhotoId && edit.content.photoId === previousPhotoId) {
        // The edit keeps the photo it was showing, if this device has it.
        const { draft } = entry.photo;
        const photo = draft && this.#keepPhoto(entry, draft);
        entry.edit = {
          ...edit,
          photo,
          content: { ...edit.content, photoId: photo?.id ?? null },
        };
      }
      if (previousPhotoId && !entry.photoSource) {
        entry.oldPhotoIds.add(previousPhotoId);
        this.#releaseOldPhotos(entry);
      }
      entry.photoSource = undefined;
      this.#loadPhoto(entry);
    }
    this.#setEdit(entry, entry.edit);
  }

  /**
   * Deletes replaced photos once the server's version cannot name them. Until
   * then the change that replaced one can still lose to another device's, and
   * this may be the only copy.
   */
  #releaseOldPhotos(entry: Entry): void {
    const { id, content, base, oldPhotoIds, writeIds } = entry;
    // A save without an answer may be the one the server has.
    if (writeIds.length > 0) return;
    for (const photoId of oldPhotoIds) {
      if (photoId === base.content.photoId) continue;
      oldPhotoIds.delete(photoId);
      if (photoId !== content.photoId) {
        void this.#device.removePhoto(id, photoId);
      }
    }
  }

  /** Gives the draft its photo, under an ID and a key of its own. */
  #attach(entry: Entry, draft: PhotoDraft): void {
    entry.photo = this.#keepPhoto(entry, draft, entry.id);
    this.#renamePhoto(entry, entry.photo.id);
  }

  /** The draft's photo has a new ID, or is gone. An unsaved edit follows it. */
  #renamePhoto(entry: Entry, photoId: string | null): void {
    const { content, edit } = entry;
    const rename = (version: DraftContent) =>
      version.photoId === content.photoId ? { ...version, photoId } : version;
    if (edit) {
      entry.edit = {
        ...edit,
        base: rename(edit.base),
        content: rename(edit.content),
      };
    }
    this.#setContent(entry, rename(content));
  }

  /** Stores a photo in this browser and says so if it could not be. */
  #keepPhoto(entry: Entry, draft: PhotoDraft, draftId?: string): EntryPhoto {
    const id = crypto.randomUUID();
    const photo: EntryPhoto = { id, state: "ready", draft };
    const write = this.#device.savePhoto(
      { draftId: draftId ?? id, photoId: id, expiresAt: entry.expiresAt },
      draft
    );
    void this.#noteStoring(id, write).then((isStored) => {
      if (isStored) return;
      const { edit } = entry;
      if (entry.photo.id === id) {
        entry.photo = { ...entry.photo, isUnkept: true };
      } else if (edit?.photo?.id === id) {
        entry.edit = { ...edit, photo: { ...edit.photo, isUnkept: true } };
      }
      this.#touch(entry);
      this.#publish();
    });
    return photo;
  }

  // Unsaved edits

  #changeEdit(id: string, change: (edit: Edit, entry: Entry) => Edit): void {
    const entry = this.#entries.get(id);
    if (!entry || entry.approving || entry.discarding) return;
    const { content } = entry;
    entry.approvalError = "";
    this.#setEdit(entry, change(entry.edit ?? { base: content, content }, entry));
    this.#store(entry);
    this.#publish();
  }

  /** An edit that matches the draft again has nothing left to save. */
  #setEdit(entry: Entry, edit: Edit | null): void {
    const previous = entry.edit?.photo;
    const hasChanges =
      edit &&
      !sameDraftContent(edit.content, edit.base) &&
      !sameDraftContent(edit.content, entry.content);
    entry.edit = hasChanges ? edit : null;
    if (previous && previous.id !== entry.edit?.photo?.id) {
      void this.#device.removePhoto(previous.id, previous.id);
    }
    this.#touch(entry);
  }

  /** Continues an edit on `entry`, which holds the version it was made to. */
  #moveEdit(edit: Edit, version: DraftContent, entry: Entry): void {
    const { photoId, versionOf } = entry.content;
    const follow = (content: DraftContent): DraftContent => ({
      ...content,
      versionOf,
      photoId: content.photoId === version.photoId ? photoId : content.photoId,
    });
    this.#setEdit(entry, {
      ...edit,
      base: follow(edit.base),
      content: follow(edit.content),
    });
    if (edit.photo?.state === "loading") this.#loadEditPhoto(entry, edit.photo);
  }

  #loadEditPhoto(entry: Entry, photo: EntryPhoto): void {
    void this.#device.loadPhoto(photo.id, photo.id).then((draft) => {
      const { edit } = entry;
      if (this.#entries.get(entry.id) !== entry || edit?.photo !== photo) return;
      // Without its bytes, the choice of photo is lost but not the rest.
      this.#setEdit(
        entry,
        draft
          ? { ...edit, photo: { ...photo, state: "ready", draft } }
          : {
              ...edit,
              photo: undefined,
              content: { ...edit.content, photoId: entry.content.photoId },
            }
      );
      this.#store(entry);
      this.#publish();
    });
  }

  #loadPhoto(entry: Entry): void {
    const { photoId } = entry.content;
    if (!photoId) {
      entry.photo = NO_PHOTO;
      return;
    }
    if (entry.photo.id === photoId) return;
    const loading: EntryPhoto = { id: photoId, state: "loading" };
    entry.photo = loading;
    void this.#device.loadPhoto(entry.photoSource ?? entry.id, photoId).then((draft) => {
      if (this.#entries.get(entry.id) !== entry || entry.photo !== loading) return;
      if (entry.photoSource && draft) {
        this.#attach(entry, draft);
        this.#changed(entry);
        return;
      }
      entry.photo = draft
        ? { ...loading, state: "ready", draft }
        : { ...loading, state: "elsewhere" };
      this.#dropLostPhoto(entry);
      this.#touch(entry);
      this.#publish();
      this.#schedule();
    });
  }

  #noteStoring(id: string, write: Promise<boolean>): Promise<boolean> {
    this.#storing.set(id, write);
    return write.finally(() => {
      if (this.#storing.get(id) === write) this.#storing.delete(id);
    });
  }

  /** What this browser is still storing that the server does not have either. */
  #writesOf(entry: Entry): Promise<boolean>[] {
    if (!this.#needsRecovery(entry)) return [];
    const ids = [entry.id, entry.edit?.photo?.id];
    if (this.#isPhotoOnlyHere(entry)) ids.push(entry.photo.id);
    return ids.flatMap((id) => (id && this.#storing.get(id)) || []);
  }

  #isStoring(entry: Entry): boolean {
    return this.#writesOf(entry).length > 0;
  }

  /**
   * Until this browser has the work, closing the page while it is being sent
   * could lose it. Storage that refuses or never answers does not stop an
   * approval. Leaving the page warns for as long as that is the only copy.
   */
  async #whenStored(entry: Entry): Promise<void> {
    const writes = this.#writesOf(entry);
    if (writes.length === 0) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeUp = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, STORE_WAIT_MS);
    });
    await Promise.race([Promise.allSettled(writes), timeUp]);
    clearTimeout(timer);
  }

  /** Keeps unsaved and unsynced work in this browser, and nothing else. */
  #store(entry: Entry): void {
    // Keep the text and its photo reference together through an offline restart.
    if (!this.#needsRecovery(entry)) {
      this.#unkept.delete(entry.id);
      void this.#device.remove(entry.id);
      return;
    }
    const { id, capturedAt, expiresAt, content, base } = entry;
    const write = this.#device.put({
      id,
      capturedAt,
      expiresAt,
      content,
      base,
      writeIds: [...entry.writeIds],
      discarding: entry.discarding,
      photoSource: entry.photoSource,
      edit: entry.edit
        ? { base: entry.edit.base, content: entry.edit.content }
        : undefined,
    });
    void this.#noteStoring(id, write).then((isKept) => {
      if (this.#entries.get(id) !== entry || !this.#needsRecovery(entry)) return;
      if (this.#unkept.has(id) === !isKept) return;
      if (isKept) this.#unkept.delete(id);
      else this.#unkept.add(id);
      this.#publish();
    });
  }

  #finish(entry: Entry, reason: DraftEnding, here: boolean): void {
    if (this.#entries.get(entry.id) !== entry) return;
    this.#entries.delete(entry.id);
    this.#unkept.delete(entry.id);
    this.#finished.add(entry.id);
    this.#setEdit(entry, null);
    void this.#device.remove(entry.id);
    if (entry.content.photoId && !entry.photoSource) {
      entry.oldPhotoIds.add(entry.content.photoId);
    }
    for (const photoId of entry.oldPhotoIds) {
      void this.#device.removePhoto(entry.id, photoId);
    }
    if (!entry.discarding) {
      this.#emit({ type: "removed", id: entry.id, reason, here });
    }
    this.#publish();
  }

  #expire(): void {
    const now = Date.now();
    for (const entry of [...this.#entries.values()]) {
      if (entry.expiresAt <= now) this.#finish(entry, "expired", false);
    }
    this.#scheduleExpiry();
  }

  #scheduleExpiry(): void {
    clearTimeout(this.#expiryTimer);
    if (this.#isClosed || this.#entries.size === 0) return;
    const next = Math.min(
      ...[...this.#entries.values()].map((entry) => entry.expiresAt)
    );
    this.#expiryTimer = setTimeout(
      () => this.#expire(),
      Math.min(Math.max(0, next - Date.now()), MAX_TIMER_MS)
    );
  }

  // Publishing

  #describe(entry: Entry): OpenDraft {
    const isPhotoOnlyHere = this.#isPhotoOnlyHere(entry);
    const isPending = isUnsynced(entry) || isPhotoOnlyHere;
    const cannotSend =
      Boolean(entry.photoSource) ||
      Boolean(entry.syncError) ||
      entry.photo.isRefused ||
      entry.unanswered ||
      this.#connection === "needed";
    const { edit } = entry;
    const own = {
      photoState: this.#canLoadPhoto(entry) ? "loading" : entry.photo.state,
      photo: entry.photo.draft,
    } as const;
    return {
      id: entry.id,
      capturedAt: entry.capturedAt,
      expiresAt: entry.expiresAt,
      content: entry.content,
      edit: edit && {
        content: edit.content,
        ...(edit.photo
          ? { photoState: edit.photo.state, photo: edit.photo.draft }
          : edit.content.photoId
            ? own
            : { photoState: "none" }),
        changedElsewhere: !sameDraftContent(edit.base, entry.content),
      },
      ...own,
      photoAtRisk: this.#isPhotoUnkept(entry),
      isPhotoWaiting: isPhotoOnlyHere && !isUnsynced(entry),
      sync: !isPending ? "saved" : cannotSend ? "waiting" : "saving",
      syncError: entry.syncError || entry.photo.syncError || "",
      isApproving: entry.approving,
      approvalError: entry.approvalError,
      endedAs: entry.endedAs ?? (entry.otherVersionSaved ? "approved" : null),
      remoteChanges: entry.remoteChanges,
    };
  }

  #touch(entry: Entry): void {
    entry.view = null;
    this.#snapshot = null;
  }

  #emit(event: DraftEvent): void {
    for (const listener of this.#eventListeners) listener(event);
  }

  #publish(): void {
    this.#snapshot = null;
    this.#scheduleExpiry();
    for (const listener of this.#listeners) listener();
  }
}

/** Every version of one capture shares the ID of the first. */
function captureIdOf({ id, content }: Pick<Entry, "id" | "content">): string {
  return content.versionOf ?? id;
}

/** Whether this page has anything the server has not confirmed. */
function isUnsynced(entry: Entry): boolean {
  return (
    entry.base.revision === 0 ||
    entry.writeIds.length > 0 ||
    entry.discarding ||
    !sameDraftContent(entry.content, entry.base.content)
  );
}
