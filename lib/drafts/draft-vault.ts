import type { DeviceDraftStore } from "@/lib/drafts/device-draft-store";
import {
  createDraftCode,
  deriveDraftKey,
  readDraftCode,
  type DraftKey,
} from "@/lib/drafts/draft-code";
import type { DraftContent } from "@/lib/drafts/draft-content";
import type {
  DiscardDraftRequest,
  DraftMoved,
  DraftPhotoReference,
  DraftVersion,
  EndedDraft,
  SaveDraftRequest,
  SaveDraftResult,
  SavePhotoResult,
  SealedVersion,
} from "@/lib/drafts/draft-sync";
import type { DraftTransport } from "@/lib/drafts/draft-transport";
import {
  openDraft,
  openPhoto,
  sealDraft,
  sealPhoto,
} from "@/lib/drafts/sealed-draft";
import type { PhotoDraft } from "@/lib/evidence/normalize-evidence-photo";

/** A draft as this device reads it. */
export type OpenedVersion = DraftVersion<DraftContent>;

/**
 * Whether this browser can open the teacher's drafts.
 * - `unset`: no device has made a code yet. The first save here makes one.
 * - `needed`: another device made the code and it has not been entered here.
 */
export type DraftConnection = "unknown" | "unset" | "connected" | "needed";

/** The code this browser holds, with the key made from it. */
export type HeldDraftCode = {
  code: string;
  key: DraftKey;
  /** Made here and never shown to the teacher, so no other device can have it. */
  isNew?: boolean;
  /** Only quiets the reminder. The teacher still has not seen the code. */
  isReminderDismissed?: boolean;
};

/** What the teacher has done about a new code. */
export type DraftCodeProgress = Pick<
  HeldDraftCode,
  "isNew" | "isReminderDismissed"
>;

export type ConnectResult = "connected" | "incomplete" | "wrong";

export type StartOverOptions = {
  /** Without this, a code that still protects open drafts is not replaced. */
  deleteDrafts: boolean;
};

/** `no_room` means this browser cannot keep a code, so nothing was changed. */
export type StartOverResult = "started" | "drafts_waiting" | "no_room";

export type OpenedListing = {
  drafts: OpenedVersion[];
  ended: EndedDraft[];
  photoIds: string[];
  /** Drafts on the account that this browser cannot open. */
  locked: number;
};

export type VaultSaveResult =
  | SaveDraftResult<OpenedVersion>
  | { status: "needs_code" };

/** What `DraftStore` uses to keep readable drafts in step with other devices. */
export type DraftVault = {
  readonly connection: DraftConnection;
  readonly held: HeldDraftCode | null;
  /** Finds the code this browser kept, so saving need not wait for a list. */
  loadCode(): Promise<void>;
  list(): Promise<OpenedListing>;
  save(
    request: SaveDraftRequest<DraftContent>,
    options?: { keepalive?: boolean }
  ): Promise<VaultSaveResult>;
  discard(request: DiscardDraftRequest): Promise<DraftMoved<OpenedVersion>>;
  open(version: SealedVersion): Promise<OpenedVersion | null>;
  /** Both need a connected browser. */
  savePhoto(
    reference: DraftPhotoReference,
    photo: PhotoDraft
  ): Promise<SavePhotoResult>;
  loadPhoto(reference: DraftPhotoReference): Promise<PhotoDraft | null>;
  connect(typed: string): Promise<ConnectResult>;
  startOver(options: StartOverOptions): Promise<StartOverResult>;
  markCodeShown(): void;
  dismissCodeReminder(): void;
  isServerReachable(): Promise<boolean>;
};

const NO_ROOM_FOR_CODE =
  "This browser cannot keep your draft code, so the draft stays here.";

/**
 * Stands between readable drafts and the network. It holds the teacher's key,
 * seals everything on the way out and opens it on the way in. The server says
 * only which code it expects, so a wrong answer can stop sync but not expose
 * anything.
 */
export class SealingDraftVault implements DraftVault {
  readonly #workspaceId: string;
  readonly #transport: DraftTransport;
  readonly #device: DeviceDraftStore;
  #held: HeldDraftCode | null = null;
  /** The key ID on the account. Undefined until the server has said. */
  #expected: string | null | undefined;
  #preparing: Promise<HeldDraftCode | null | "no_room"> | null = null;

  constructor(
    workspaceId: string,
    transport: DraftTransport,
    device: DeviceDraftStore
  ) {
    this.#workspaceId = workspaceId;
    this.#transport = transport;
    this.#device = device;
  }

  get held(): HeldDraftCode | null {
    return this.#held;
  }

  get connection(): DraftConnection {
    if (this.#expected === undefined) return this.#held ? "connected" : "unknown";
    if (this.#expected === null) return "unset";
    return this.#held?.key.id === this.#expected ? "connected" : "needed";
  }

  async loadCode(): Promise<void> {
    this.#held ??= await this.#device.loadCode();
  }

  async list(): Promise<OpenedListing> {
    const listing = await this.#transport.list();
    await this.#expect(listing.keyId);
    const opened = await Promise.all(listing.drafts.map((draft) => this.open(draft)));
    const drafts = opened.filter((draft) => draft !== null);
    return {
      drafts,
      ended: listing.ended,
      photoIds: listing.photoIds,
      locked: listing.drafts.length - drafts.length,
    };
  }

  async open(version: SealedVersion): Promise<OpenedVersion | null> {
    if (this.connection !== "connected" || !this.#held) return null;
    const content = await openDraft(
      this.#held.key,
      { workspaceId: this.#workspaceId, draftId: version.id },
      version.content
    );
    return content && { ...version, content };
  }

  async save(
    { content, ...request }: SaveDraftRequest<DraftContent>,
    options?: { keepalive?: boolean }
  ): Promise<VaultSaveResult> {
    const held = await this.#codeForSaving();
    if (held === "no_room") return { status: "rejected", error: NO_ROOM_FOR_CODE };
    if (!held) return { status: "needs_code" };

    const result = await this.#transport.save(
      {
        ...request,
        keyId: held.key.id,
        photoId: content.photoId,
        content: await sealDraft(
          held.key,
          { workspaceId: this.#workspaceId, draftId: request.id },
          content
        ),
      },
      options
    );
    if (result.status === "other_key") {
      await this.#expect(result.keyId);
      return { status: "needs_code" };
    }
    return result.status === "changed" ? this.#openMoved(result) : result;
  }

  async discard(request: DiscardDraftRequest): Promise<DraftMoved<OpenedVersion>> {
    const result = await this.#transport.discard(request);
    return result.status === "changed" ? this.#openMoved(result) : result;
  }

  async savePhoto(
    reference: DraftPhotoReference,
    photo: PhotoDraft
  ): Promise<SavePhotoResult> {
    return this.#transport.savePhoto(
      reference,
      await sealPhoto(
        this.#connectedKey(),
        { workspaceId: this.#workspaceId, ...reference },
        photo
      )
    );
  }

  async loadPhoto(reference: DraftPhotoReference): Promise<PhotoDraft | null> {
    const key = this.#connectedKey();
    const sealed = await this.#transport.loadPhoto(reference);
    return (
      sealed &&
      openPhoto(key, { workspaceId: this.#workspaceId, ...reference }, sealed)
    );
  }

  async connect(typed: string): Promise<ConnectResult> {
    const code = readDraftCode(typed);
    if (!code) return "incomplete";
    const key = await deriveDraftKey(code, this.#workspaceId);
    if (key.id !== this.#expected) return "wrong";

    const held = { code, key };
    // If this browser cannot keep it, it still works until the page closes.
    await this.#device.saveCode(held, { replace: true });
    this.#held = held;
    return "connected";
  }

  async startOver({ deleteDrafts }: StartOverOptions): Promise<StartOverResult> {
    const held = await this.#createCode({ replace: true });
    if (!held) return "no_room";
    const { keyId } = await this.#transport.replaceKey({
      from: this.#expected ?? null,
      to: held.key.id,
      deleteDrafts,
    });
    this.#held = held;
    this.#expected = keyId;
    return held.key.id === keyId ? "started" : "drafts_waiting";
  }

  markCodeShown(): void {
    this.#noteProgress({ isNew: false });
  }

  dismissCodeReminder(): void {
    this.#noteProgress({ isReminderDismissed: true });
  }

  #noteProgress(progress: DraftCodeProgress): void {
    if (!this.#held?.isNew) return;
    this.#held = { ...this.#held, ...progress };
    void this.#device.noteCodeProgress(this.#held.key.id, progress);
  }

  isServerReachable(): Promise<boolean> {
    return this.#transport.isReachable();
  }

  /** Another tab may have connected this browser since, so look again. */
  async #expect(keyId: string | null): Promise<void> {
    if (!this.#held || this.#held.key.id !== keyId) {
      this.#held = (await this.#device.loadCode()) ?? this.#held;
    }
    this.#expected = keyId;
  }

  #connectedKey(): DraftKey {
    if (this.connection !== "connected" || !this.#held) {
      throw new Error("This browser is not connected.");
    }
    return this.#held.key;
  }

  #codeForSaving(): Promise<HeldDraftCode | null | "no_room"> {
    if (this.connection === "connected") return Promise.resolve(this.#held);
    if (this.connection !== "unset") return Promise.resolve(null);
    // Several captures can be saved at once, and they must share one code.
    this.#preparing ??= this.#prepareFirstCode().finally(() => {
      this.#preparing = null;
    });
    return this.#preparing;
  }

  async #prepareFirstCode(): Promise<HeldDraftCode | null | "no_room"> {
    const held = this.#held ?? (await this.#createCode({ replace: false }));
    if (!held) return "no_room";
    const { keyId } = await this.#transport.replaceKey({
      from: null,
      to: held.key.id,
      deleteDrafts: false,
    });
    this.#held = held;
    this.#expected = keyId;
    return this.connection === "connected" ? held : null;
  }

  /** A code that is not kept would lock its drafts once this page closes. */
  async #createCode(options: { replace: boolean }): Promise<HeldDraftCode | null> {
    const code = createDraftCode();
    const key = await deriveDraftKey(code, this.#workspaceId);
    return this.#device.saveCode({ code, key, isNew: true }, options);
  }

  async #openMoved({
    draft,
  }: {
    draft: SealedVersion;
  }): Promise<DraftMoved<OpenedVersion>> {
    const opened = await this.open(draft);
    if (!opened) throw new Error("A saved draft could not be opened.");
    return { status: "changed", draft: opened };
  }
}
