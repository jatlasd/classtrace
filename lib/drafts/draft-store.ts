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
} from "@/lib/drafts/draft-vault";
import type { DraftPhotoState } from "@/lib/evidence/capture-validation";
import type { PhotoDraft } from "@/lib/evidence/normalize-evidence-photo";

/** `waiting` means the server has not confirmed the latest work and cannot now. */
export type DraftSync = "saved" | "saving" | "waiting";

export type OpenDraft = {
  id: string;
  capturedAt: number;
  expiresAt: number;
  content: DraftContent;
  photoState: DraftPhotoState;
  photo?: PhotoDraft;
  /** The photo is only in memory, so closing the page would lose it. */
  photoAtRisk: boolean;
  sync: DraftSync;
  /** The rest of the draft is saved, and `sync` is about its photo. */
  isPhotoWaiting: boolean;
  /** Why the server will not take this draft, until something changes. */
  syncError: string;
  /** Ended on another device while this one had different work. */
  endedAs: DraftEnding | null;
  /** Counts the times another device's work has changed this draft here. */
  remoteChanges: number;
};

export type DraftsSnapshot = {
  /** `unavailable` means the saved list could not be loaded yet. */
  status: "loading" | "ready" | "unavailable";
  drafts: OpenDraft[];
  closed?: boolean;
  showCodeReminder?: boolean;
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
  | { type: "other_account" };

type ApprovalResult = { success: boolean; draft?: DraftMoved<SealedVersion> };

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

type Entry = {
  id: string;
  capturedAt: number;
  expiresAt: number;
  content: DraftContent;
  /** The server's version that `content` starts from. Zero is never confirmed. */
  base: DraftBase;
  /** Saves sent without an answer. The server may still have taken any of them. */
  writeIds: string[];
  lastWrite: { id: string; content: DraftContent } | null;
  endedAs: DraftEnding | null;
  discarding: boolean;
  approving: boolean;
  syncError: string;
  /** The server did not answer last time, and has not since. */
  unanswered: boolean;
  /** When the next save may start. */
  dueAt: number;
  request: Promise<void> | null;
  /** The listing clock when the server last confirmed this draft. */
  confirmedAt: number;
  photo: EntryPhoto;
  photoSource?: string;
  remoteChanges: number;
  view: OpenDraft | null;
};

const AUTOSAVE_DELAY_MS = 700;
const RETRY_DELAYS_MS = [2_000, 5_000, 15_000, 30_000, 60_000];
const MAX_TIMER_MS = 2 ** 31 - 1;
const APPROVAL_ATTEMPTS = 3;
const NO_PHOTO: EntryPhoto = { id: "", state: "none" };

const CHANGED_ELSEWHERE =
  "This draft was just changed on another device. Review it again before approving.";

/**
 * Keeps one page's drafts in step with the teacher's other devices. Every
 * change shows here at once, is kept in this browser until the server confirms
 * it, and is only ever saved over the version it was based on. A browser that
 * does not have the draft code still captures, reviews and approves its own
 * drafts, and syncs them once it is connected.
 */
export class DraftStore {
  readonly #openVault: (device: DeviceDraftStore) => DraftVault;
  readonly #openDevice: () => DeviceDraftStore;
  #device: DeviceDraftStore;
  #vault: DraftVault;
  readonly #entries = new Map<string, Entry>();
  /** Finished here, so an older listing cannot bring them back. */
  readonly #finished = new Set<string>();
  /** Photos the server has, so this browser's copy is not the only one. */
  readonly #syncedPhotos = new Set<string>();
  readonly #listeners = new Set<() => void>();
  readonly #eventListeners = new Set<(event: DraftEvent) => void>();

  #status: DraftsSnapshot["status"] = "loading";
  #connection: DraftConnection = "unknown";
  #lockedDrafts = 0;
  readonly #unkept = new Set<string>();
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
    this.#snapshot ??= {
      status: this.#status,
      closed: this.#isClosed,
      showCodeReminder: this.#connection === "connected" && this.#vault.createdCode,
      connection: this.#connection,
      lockedDrafts: this.#lockedDrafts,
      keepsUnsyncedWork: this.#unkept.size === 0,
      recoveryIncomplete: this.#device.recoveryIncomplete,
      drafts: [...this.#entries.values()]
        .filter((entry) => !entry.discarding)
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
  get atRisk(): { drafts: number; photos: number; lockedOut: number } {
    const entries = [...this.#entries.values()];
    const mayBeOnlyCode = this.#connection === "connected";
    return {
      lockedOut: mayBeOnlyCode
        ? entries.filter((entry) => !entry.discarding && !isUnsynced(entry)).length
        : 0,
      drafts: entries.filter((entry) => isUnsynced(entry))
        .length,
      photos: entries.filter(
        (entry) => !entry.discarding && this.#isPhotoOnlyHere(entry)
      ).length,
    };
  }

  // The teacher's work

  capture(capture: {
    rawNote: string;
    rosterStudentId: string | null;
    photo?: PhotoDraft;
  }): string {
    if (this.#isClosed) throw new Error("Draft session closed.");
    const capturedAt = Date.now();
    const content = createDraftContent({
      rawNote: capture.rawNote,
      capturedAt,
      rosterStudentId: capture.rosterStudentId,
      photoId: null,
    });
    const entry = this.#add({
      id: crypto.randomUUID(),
      capturedAt,
      expiresAt: capturedAt + DRAFT_LIFETIME_MS,
      content,
      base: { revision: 0, writeId: "", content },
    });
    if (capture.photo) this.#attach(entry, capture.photo);
    this.#changed(entry, 0);
    return entry.id;
  }

  /** Publish all of a review's edits as one version, including any photo decision. */
  saveReview(base: OpenDraft, changes: DraftReviewChanges, photo?: PhotoDraft | null): void {
    const { id } = base;
    const entry = this.#entries.get(id);
    if (!entry || entry.approving || entry.endedAs || entry.discarding) return;
    const content = { ...base.content, ...changes };
    if (photo === null) content.photoId = null;
    if (!photo && sameDraftContent(content, base.content)) return;
    if (!sameDraftContent(base.content, entry.content) &&
        (photo || !sameDraftContent(content, entry.content))) {
      const copy = this.#copy(entry, {
        ...content,
        photoId: photo ? null : content.photoId,
        versionOf: content.versionOf ?? id,
      }, id, base.photo);
      if (photo) this.#attach(copy, photo);
      this.#emit({ type: "split", id, copyId: copy.id });
      this.#changed(copy, 0);
      return;
    }
    if (!photo && sameDraftContent(content, entry.content)) return;
    this.#setContent(entry, content);
    if (photo) this.#attach(entry, photo);
    this.#changed(entry, 0);
  }

  change(id: string, changes: DraftReviewChanges): void {
    const entry = this.#entries.get(id);
    if (!entry || entry.approving || entry.endedAs) return;
    const content = { ...entry.content, ...changes };
    if (sameDraftContent(content, entry.content)) return;
    this.#setContent(entry, content);
    this.#changed(entry, AUTOSAVE_DELAY_MS);
  }

  attachPhoto(id: string, photo: PhotoDraft): void {
    const entry = this.#entries.get(id);
    if (!entry || entry.approving || entry.endedAs) return;
    this.#attach(entry, photo);
    this.#changed(entry, 0);
  }

  removePhoto(id: string): void {
    this.change(id, { photoId: null });
  }

  discard(id: string): void {
    const entry = this.#entries.get(id);
    if (!entry || entry.approving) return;
    const reachedServer = entry.base.revision > 0 || entry.writeIds.length > 0;
    if (entry.endedAs || !reachedServer) {
      this.#finish(entry, "discarded", true);
      return;
    }
    entry.discarding = true;
    this.#emit({ type: "removed", id, reason: "discarded", here: true });
    this.#changed(entry, 0);
  }

  /** Starts a separate draft from work whose original has already ended. */
  keepAsNew(id: string): string | null {
    const entry = this.#entries.get(id);
    if (!entry?.endedAs) return null;
    const copy = this.#copy(entry, { ...entry.content, versionOf: null });
    this.#finish(entry, "discarded", true);
    this.#changed(copy, 0);
    return copy.id;
  }

  /**
   * Submits exactly the content the teacher reviewed, against the version it
   * came from. If either moved, nothing is saved and the teacher looks again.
   */
  async approve<Result extends ApprovalResult>(
    id: string,
    reviewed: DraftContent,
    submit: (revision: number) => Promise<Result>
  ): Promise<Result | { success: false; error: string }> {
    const entry = this.#entries.get(id);
    if (!entry || entry.approving) {
      return { success: false, error: "This draft is no longer open." };
    }

    entry.approving = true;
    this.#touch(entry);
    try {
      await entry.request;
      for (let attempt = 0; attempt < APPROVAL_ATTEMPTS; attempt += 1) {
        if (
          this.#entries.get(id) !== entry ||
          entry.endedAs ||
          !sameDraftContent(entry.content, reviewed)
        ) {
          return { success: false, error: CHANGED_ELSEWHERE };
        }

        const result = await submit(entry.base.revision);
        if (result.success) {
          this.#finish(entry, "approved", true);
          return result;
        }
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
    } finally {
      entry.approving = false;
      if (this.#entries.get(id) === entry) this.#changed(entry, 0);
    }
  }

  /**
   * Deletes the drafts that match, such as those about a student who has just
   * been deleted. The server cannot tell which ones they are.
   */
  discardMatching(matches: (content: DraftContent) => boolean): void {
    for (const entry of [...this.#entries.values()]) {
      if (!entry.discarding && matches(entry.content)) this.discard(entry.id);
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

  /**
   * Makes a new code when nobody has the old one, which deletes the drafts it
   * protected. False when this browser could not keep a new code.
   */
  async startOver(): Promise<boolean> {
    if (this.#isClosed) return false;
    const hasStarted = await this.#vault.startOver();
    if (hasStarted) await this.#reconnect();
    return hasStarted;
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
      const requests: Promise<void>[] = [];
      for (const entry of this.#entries.values()) {
        if (this.#canSend(entry)) void this.#send(entry);
        if (entry.request) requests.push(entry.request);
      }
      if ([...this.#entries.values()].some((entry) => this.#canSavePhoto(entry))) {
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
    this.#unkept.clear();
    this.#syncedPhotos.clear();
    this.#finished.clear();
    this.#connection = "unknown";
    this.#lockedDrafts = 0;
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
    let listing: OpenedListing;
    try {
      listing = await vault.list();
    } catch (error) {
      if (this.#isClosed || vault !== this.#vault) return;
      this.#noteConnection();
      this.#handleFailure(error);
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
    this.#publish();
    const retained = new Set([...this.#entries.values()].map((entry) => entry.photoSource ?? entry.id));
    await this.#device.sweep(listing.ended.map(({ id }) => id).filter((id) => !retained.has(id)));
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
      copy = this.#copy(entry, { ...mine, versionOf: mine.versionOf ?? entry.id });
      this.#emit({ type: "split", id: entry.id, copyId: copy.id });
    }
    entry.remoteChanges += 1;
    this.#setContent(entry, theirs.content);
    this.#confirm(entry, theirs, theirs.expiresAt);
    if (copy) this.#changed(copy, 0);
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

  #send(entry: Entry, keepalive = false): Promise<void> {
    const request = (
      entry.discarding ? this.#sendDiscard(entry) : this.#sendSave(entry, keepalive)
    )
      .then(() => {
        entry.unanswered = false;
        this.#handleSuccess();
      })
      .catch((error: unknown) => this.#handleFailure(error, entry))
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

  #handleFailure(error: unknown, entry?: Entry): void {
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
    const delay =
      RETRY_DELAYS_MS[Math.min(this.#failures, RETRY_DELAYS_MS.length - 1)];
    this.#failures += 1;
    this.#retryAt = Date.now() + delay;
    if (entry) entry.unanswered = true;
  }

  /** One timer covers the next autosave, retry or reload of the list. */
  #schedule(): void {
    clearTimeout(this.#syncTimer);
    if (this.#isClosed) return;

    const due = [...this.#entries.values()]
      .filter((entry) => this.#canSend(entry))
      .map((entry) => entry.dueAt);
    if (this.#status === "unavailable" && !this.#refreshing) {
      due.push(this.#retryAt);
    }
    if (!this.#movingPhoto && this.#nextPhoto()) due.push(0);
    if (due.length === 0) return;

    const next = Math.max(Math.min(...due), this.#retryAt);
    this.#syncTimer = setTimeout(
      () => this.#syncDue(),
      Math.max(0, next - Date.now())
    );
  }

  #syncDue(): void {
    if (this.#status === "unavailable") void this.refresh();
    const now = Date.now();
    for (const entry of this.#entries.values()) {
      if (entry.dueAt <= now && this.#canSend(entry)) void this.#send(entry);
    }
    if (this.#nextPhoto()) void this.#movePhoto();
    this.#schedule();
  }

  // Photos

  #hasPendingPhoto({ photo }: Entry): boolean {
    return (photo.state === "loading" || photo.state === "ready") &&
      !this.#syncedPhotos.has(photo.id);
  }

  #needsRecovery(entry: Entry): boolean {
    return isUnsynced(entry) || this.#hasPendingPhoto(entry);
  }

  #isPhotoOnlyHere({ photo }: Entry): boolean {
    return photo.state === "ready" && !this.#syncedPhotos.has(photo.id);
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
    const reference = { draftId: entry.photoSource ?? entry.id, photoId: photo.id };
    let moved = photo;
    try {
      moved = photo.draft
        ? await this.#savePhoto(reference, photo, photo.draft)
        : await this.#loadSyncedPhoto(reference, entry.expiresAt);
      this.#handleSuccess();
    } catch (error) {
      if (error instanceof DraftTransportError && error.kind !== "refused") {
        this.#handleFailure(error);
      } else {
        const syncError = "This photo could not be synced.";
        moved = { ...photo, isRefused: true, syncError };
      }
    }
    if (this.#entries.get(entry.id) !== entry || entry.photo !== photo) return;
    if (entry.photoSource && moved.draft) {
      this.attachPhoto(entry.id, moved.draft);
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

  #add(
    draft: Pick<Entry, "id" | "capturedAt" | "expiresAt" | "content" | "base" | "photoSource">
  ): Entry {
    const entry: Entry = {
      id: draft.id,
      capturedAt: draft.capturedAt,
      expiresAt: draft.expiresAt,
      content: draft.content,
      base: draft.base,
      writeIds: [],
      lastWrite: null,
      endedAs: null,
      discarding: false,
      approving: false,
      syncError: "",
      unanswered: false,
      dueAt: 0,
      request: null,
      confirmedAt: this.#clock,
      photo: NO_PHOTO,
      photoSource: draft.photoSource,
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
    source = entry.photoSource ?? entry.id,
    originalPhoto?: PhotoDraft
  ): Entry {
    const { capturedAt, photo } = entry;
    const ready = version.photoId ? originalPhoto ?? (photo.id === version.photoId ? photo.draft : undefined) : undefined;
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

  /** Continues work that another page on this device left unsynced. */
  #resume(work: UnsyncedDraft): void {
    if (work.expiresAt <= Date.now()) return;
    const open = this.#entries.get(work.id);
    if (open && isUnsynced(open)) {
      // Two pages changed the same draft, so the work of both is kept.
      open.writeIds.push(...work.writeIds);
      this.#store(open);
      if (work.discarding || sameDraftContent(work.content, open.content)) return;
      const copy = this.#copy(
        open,
        { ...work.content, versionOf: work.content.versionOf ?? open.id },
        work.photoSource ?? work.id
      );
      this.#emit({ type: "split", id: open.id, copyId: copy.id });
      this.#changed(copy, 0);
      return;
    }

    const entry = open ?? this.#add(work);
    const { base, expiresAt } = entry;
    entry.base = work.base;
    entry.writeIds = [...work.writeIds];
    entry.discarding = work.discarding;
    entry.content = work.content;
    entry.photoSource = work.photoSource;
    this.#receive(entry, { ...base, expiresAt });
    this.#loadPhoto(entry);
    this.#touch(entry);
    this.#store(entry);
  }

  #changed(entry: Entry, delayMs: number): void {
    entry.syncError = "";
    entry.dueAt = Date.now() + delayMs;
    this.#touch(entry);
    this.#store(entry);
    this.#publish();
    if (delayMs === 0 && this.#canSend(entry)) {
      void this.#send(entry);
    }
    this.#schedule();
  }

  #setContent(entry: Entry, content: DraftContent): void {
    const previousPhotoId = entry.content.photoId;
    entry.content = content;
    this.#touch(entry);
    if (content.photoId === previousPhotoId) return;
    if (previousPhotoId && !entry.photoSource) {
      void this.#device.removePhoto(entry.id, previousPhotoId);
    }
    entry.photoSource = undefined;
    this.#loadPhoto(entry);
  }

  #attach(entry: Entry, draft: PhotoDraft): void {
    const photoId = crypto.randomUUID();
    const photo: EntryPhoto = { id: photoId, state: "ready", draft };
    entry.photo = photo;
    this.#setContent(entry, { ...entry.content, photoId });
    const { id: draftId, expiresAt } = entry;
    void this.#device
      .savePhoto({ draftId, photoId, expiresAt }, draft)
      .then((isStored) => {
        if (isStored || entry.photo.id !== photoId) return;
        entry.photo = { ...entry.photo, isUnkept: true };
        this.#touch(entry);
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
        this.attachPhoto(entry.id, draft);
        return;
      }
      entry.photo = draft
        ? { ...loading, state: "ready", draft }
        : { ...loading, state: "elsewhere" };
      this.#touch(entry);
      this.#publish();
      this.#schedule();
    });
  }

  /** Keeps unsynced work in this browser, and only while it is unsynced. */
  #store(entry: Entry): void {
    // Keep the text and its photo reference together through an offline restart.
    if (!this.#needsRecovery(entry)) {
      this.#unkept.delete(entry.id);
      void this.#device.remove(entry.id);
      return;
    }
    const { id, capturedAt, expiresAt, content, base } = entry;
    void this.#device
      .put({
        id,
        capturedAt,
        expiresAt,
        content,
        base,
        writeIds: [...entry.writeIds],
        discarding: entry.discarding,
        photoSource: entry.photoSource,
      })
      .then((isKept) => {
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
    void this.#device.remove(entry.id);
    if (entry.content.photoId && !entry.photoSource) {
      void this.#device.removePhoto(entry.id, entry.content.photoId);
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
    return {
      id: entry.id,
      capturedAt: entry.capturedAt,
      expiresAt: entry.expiresAt,
      content: entry.content,
      photoState: this.#canLoadPhoto(entry) ? "loading" : entry.photo.state,
      photo: entry.photo.draft,
      photoAtRisk: Boolean(entry.photo.isUnkept) && isPhotoOnlyHere,
      isPhotoWaiting: isPhotoOnlyHere && !isUnsynced(entry),
      sync: !isPending ? "saved" : cannotSend ? "waiting" : "saving",
      syncError: entry.syncError || entry.photo.syncError || "",
      endedAs: entry.endedAs,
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

/** Whether this page has anything the server has not confirmed. */
function isUnsynced(entry: Entry): boolean {
  return (
    entry.base.revision === 0 ||
    entry.writeIds.length > 0 ||
    entry.discarding ||
    !sameDraftContent(entry.content, entry.base.content)
  );
}
