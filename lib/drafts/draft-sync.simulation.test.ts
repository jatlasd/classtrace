import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DraftStore, type OpenDraft } from "./draft-store";
import { createBrowserStorage, createDraftServer } from "./draft-sync-test-helper";
import type { PhotoDraft } from "@/lib/evidence/normalize-evidence-photo";

/**
 * Two devices share one teacher's drafts while they type, save, cancel, delete,
 * approve, reload and lose their connection in a random order. Whatever the
 * order, no work disappears unless the teacher let it go, and nothing the
 * teacher has not saved reaches the server.
 *
 * Every schedule comes from its seed, so a failure prints one that repeats it:
 *
 *   DRAFT_SIMULATION_SEED=123 npx vitest run lib/drafts/draft-sync.simulation.test.ts
 *
 * After changing the sync engine, try far more of them:
 *
 *   DRAFT_SIMULATION_RUNS=5000 npx vitest run lib/drafts/draft-sync.simulation.test.ts
 *
 * With both, the runs start at that seed, so several can share the work.
 */
const ONLY_SEED = process.env.DRAFT_SIMULATION_SEED;
const RUNS = Number(process.env.DRAFT_SIMULATION_RUNS ?? (ONLY_SEED ? 1 : 400));
const FIRST_SEED = Number(ONLY_SEED ?? 1);
const STEPS = 40;

/** Mulberry32. The same seed always gives the same schedule. */
function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Every text and photo is unique, so each can be followed by its label. */
function createLedger() {
  const made = new Set<string>();
  const letGo = new Set<string>();
  const saved = new Set<string>();
  let count = 0;
  return {
    made,
    letGo,
    saved,
    label(kind: string): string {
      const label = `${kind}${++count}`;
      made.add(label);
      return label;
    },
  };
}

type Version = Pick<OpenDraft, "content" | "photo">;

const textOf = ({ content }: Version) => content.evidenceNote;
const photoOf = ({ photo }: Version) => (photo ? [`photo${photo.byteSize}`] : []);
const labelsOf = (version: Version) => [textOf(version), ...photoOf(version)];

function createDevice(server: ReturnType<typeof createDraftServer>) {
  const storage = createBrowserStorage();
  let link = server.connect();
  let store = new DraftStore(link.openVault, storage.openPage);
  void store.start();
  return {
    get store() {
      return store;
    },
    get link() {
      return link;
    },
    storage,
    get drafts() {
      return store.getSnapshot().drafts;
    },
    /** The old page is gone, but a request it sent can still arrive. */
    reload() {
      const { network } = link;
      void store.close();
      link = server.connect();
      Object.assign(link.network, network);
      store = new DraftStore(link.openVault, storage.openPage);
      void store.start();
    },
  };
}

type Device = ReturnType<typeof createDevice>;

async function simulate(seed: number) {
  const random = createRandom(seed);
  const pick = <Item>(items: Item[]) => items[Math.floor(random() * items.length)];
  const server = createDraftServer();
  const { made, letGo, saved, label } = createLedger();
  const evidence = new Set<string>();
  const attempts: { id: string; revision: number; labels: string[] }[] = [];
  const devices = [createDevice(server), createDevice(server)];
  const log: string[] = [];

  const release = (labels: string[]) => labels.forEach((item) => letGo.add(item));
  const save = (labels: string[]) => labels.forEach((item) => saved.add(item));

  /** Deleting a draft deletes its photo, even where it has not arrived yet. */
  function photoNamedBy({ content: { photoId } }: Version): string[] {
    const photos = [
      photoId ? server.photos.get(photoId) : undefined,
      ...devices.flatMap(({ drafts }) =>
        drafts
          .filter(({ content }) => content.photoId === photoId)
          .map(({ photo }) => photo)
      ),
    ];
    return photoId ? photos.flatMap((photo) => (photo ? [`photo${photo.byteSize}`] : [])) : [];
  }

  function takePhoto(): PhotoDraft {
    const byteSize = Number(label("photo").slice("photo".length));
    return { byteSize, width: 4, height: 3 } as PhotoDraft;
  }

  // Weighted so that a few drafts last long enough for both devices to change
  // them. Mostly capturing and approving would leave nothing to disagree about.
  const actions: Record<string, [weight: number, (device: Device) => string]> = {
    capture: [
      5,
      ({ store }) => {
        const text = label("text");
        const photo = random() < 0.4 ? takePhoto() : undefined;
        store.capture({ rawNote: text, rosterStudentId: "student_mary", photo });
        save([text, ...(photo ? [`photo${photo.byteSize}`] : [])]);
        return text;
      },
    ],
    captureGroup: [
      2,
      ({ store }) => {
        const drafts = Array.from({ length: 2 + Math.floor(random() * 5) }, () => ({
          rawNote: label("text"),
          rosterStudentId: "student_mary",
          photo: random() < 0.2 ? takePhoto() : undefined,
        }));
        store.captureAll(drafts);
        const labels = drafts.flatMap(({ rawNote, photo }) => [
          rawNote,
          ...(photo ? [`photo${photo.byteSize}`] : []),
        ]);
        save(labels);
        return labels.join(" ");
      },
    ],
    approveCapture: [
      2,
      ({ store, link }) => {
        const text = label("text");
        const photo = random() < 0.4 ? takePhoto() : undefined;
        const labels = [text, ...(photo ? [`photo${photo.byteSize}`] : [])];
        // If it is not confirmed, it is sent as a draft.
        save(labels);
        store.approveCapture(
          { rawNote: text, rosterStudentId: "student_mary", photo },
          async (_content, approved) => {
            const id = approved.sourceDraftId;
            attempts.push({ id, revision: approved.draftRevision, labels });
            const result = await link.approve(id)(approved);
            if (result.success) evidence.add(id);
            return result;
          }
        );
        return text;
      },
    ],
    edit: [
      30,
      ({ store, drafts }) => {
        const draft = pick(drafts.filter((open) => !open.endedAs && !open.isApproving));
        if (!draft) return "";
        const before = draft.edit ?? draft;
        const text = label("text");
        store.edit(draft.id, { evidenceNote: text });
        if (draft.edit) release([textOf(before)]);
        // The teacher can only replace or remove a photo they can see.
        const choice = random();
        if (choice < 0.3 && (before.photo || before.photoState === "none")) {
          if (draft.edit && before.photo !== draft.photo) release(photoOf(before));
          store.editPhoto(draft.id, choice < 0.2 ? takePhoto() : null);
        }
        return `${textOf(before)} to ${text}`;
      },
    ],
    saveEdit: [
      26,
      ({ store, drafts }) => {
        const draft = pick(drafts.filter(({ edit, endedAs }) => edit && !endedAs));
        if (!draft?.edit) return "";
        const labels = labelsOf(draft.edit);
        save(labels);
        store.saveEdit(draft.id);
        if (!draft.edit.changedElsewhere) {
          release(labelsOf(draft).filter((item) => !labels.includes(item)));
        }
        return textOf(draft.edit);
      },
    ],
    cancelEdit: [
      3,
      ({ store, drafts }) => {
        const draft = pick(drafts.filter(({ edit }) => edit));
        if (!draft?.edit) return "";
        const kept = labelsOf(draft);
        store.cancelEdit(draft.id);
        release(labelsOf(draft.edit).filter((item) => !kept.includes(item)));
        return textOf(draft.edit);
      },
    ],
    discard: [
      2,
      ({ store, drafts }) => {
        const draft = pick(drafts.filter(({ isApproving }) => !isApproving));
        if (!draft) return "";
        release([...labelsOf(draft), ...photoNamedBy(draft)]);
        if (draft.edit) release(labelsOf(draft.edit));
        store.discard(draft.id);
        return textOf(draft);
      },
    ],
    approve: [
      3,
      ({ store, link, drafts }) => {
        const draft = pick(
          drafts.filter(
            (open) =>
              !open.endedAs &&
              !open.isApproving &&
              !open.edit &&
              (open.photo || open.photoState === "none")
          )
        );
        if (!draft) return "";
        const { id, content } = draft;
        const capture = content.versionOf ?? id;
        void store.approve(id, content, async (approved) => {
          if (evidence.has(capture)) {
            return { success: false, otherVersionSaved: true, error: "Saved." };
          }
          attempts.push({
            id,
            revision: approved.draftRevision,
            labels: labelsOf(draft),
          });
          const result = await link.approve(id)(approved);
          if (result.success) evidence.add(capture);
          return result;
        });
        return textOf(draft);
      },
    ],
    keepAsNew: [
      8,
      ({ store, drafts }) => {
        const draft = pick(drafts.filter(({ endedAs }) => endedAs));
        if (!draft) return "";
        const labels = labelsOf(draft.edit ?? draft);
        save(labels);
        store.keepAsNew(draft.id);
        release(labelsOf(draft).filter((item) => !labels.includes(item)));
        return labels.join();
      },
    ],
    connection: [
      6,
      ({ link: { network } }) => {
        network.online = !network.online;
        return network.online ? "back" : "lost";
      },
    ],
    replies: [
      4,
      ({ link: { network } }) => {
        network.loseReplies = !network.loseReplies;
        return network.loseReplies ? "lost" : "back";
      },
    ],
    storage: [
      4,
      ({ storage: { settings } }) => {
        settings.writeMs = pick([0, 0, 5, 60, 4_000]);
        return `takes ${settings.writeMs} ms`;
      },
    ],
    reload: [
      6,
      (device) => {
        // Leaving would warn, so the teacher stays. Otherwise nothing may be lost.
        if (device.store.atRisk.storing > 0) return "stayed";
        device.reload();
        return "";
      },
    ],
    refresh: [16, ({ store }) => (void store.refresh(), "")],
  };
  const names = Object.entries(actions).flatMap(([name, [weight]]) =>
    Array<string>(weight).fill(name)
  );

  await vi.advanceTimersByTimeAsync(100);
  for (const device of devices) actions.capture[1](device);
  for (let step = 0; step < STEPS; step += 1) {
    const device = pick(devices);
    // Most lost connections are short.
    if (!device.link.network.online && random() < 0.2) {
      device.link.network.online = true;
    }
    const name = pick(names);
    log.push(`device ${devices.indexOf(device)} ${name} ${actions[name][1](device)}`);
    await vi.advanceTimersByTimeAsync(pick([1, 10, 30, 900, 3_000]));
  }

  // Both devices get a good connection and are used now and then.
  for (const { link } of devices) {
    Object.assign(link.network, { online: true, loseReplies: false });
  }
  for (const { storage } of devices) storage.settings.writeMs = 0;
  for (let visit = 0; visit < 8; visit += 1) {
    for (const { store } of devices) void store.refresh();
    await vi.advanceTimersByTimeAsync(70_000);
  }

  // An approval whose answer was lost still counts if the server took it.
  for (const { id, revision, labels } of attempts) {
    const row = server.rows.get(id);
    if (row && "as" in row && row.as === "approved" && row.revision === revision + 1) {
      release(labels);
    }
  }

  const problems: string[] = [];
  const all = devices.flatMap(({ drafts }) => drafts);
  const visible = new Set(
    all.flatMap((draft) => [
      ...labelsOf(draft),
      ...(draft.edit ? labelsOf(draft.edit) : []),
    ])
  );
  for (const item of made) {
    if (!visible.has(item) && !letGo.has(item)) problems.push(`${item} was lost`);
  }
  for (const [{ content }] of server.saves.mock.calls) {
    if (!saved.has(content.evidenceNote)) {
      problems.push(`${content.evidenceNote} was sent before it was saved`);
    }
  }
  const [first, second] = devices.map(({ drafts }) =>
    drafts
      .filter(({ id }) => server.state(id).status === "changed")
      .map((draft) => `${draft.id} ${labelsOf(draft).join()}`)
      .sort()
      .join("\n")
  );
  if (first !== second) problems.push(`devices differ:\n${first}\nand\n${second}`);
  for (const draft of all) {
    if (draft.endedAs) continue;
    if (draft.sync !== "saved") problems.push(`${textOf(draft)} is still ${draft.sync}`);
    if (draft.content.photoId && !draft.photo) {
      problems.push(`${textOf(draft)} is still waiting for its photo`);
    }
  }

  await Promise.all(devices.map(({ store }) => store.close()));
  return { problems, log };
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-07T15:00:00Z") });
});

afterEach(() => {
  vi.useRealTimers();
});

it("never loses work, sends unsaved work or leaves devices apart", async () => {
  const failures: string[] = [];
  for (let seed = FIRST_SEED; seed < FIRST_SEED + RUNS; seed += 1) {
    const { problems, log } = await simulate(seed);
    vi.clearAllTimers();
    if (problems.length > 0) {
      const steps = failures.length === 0 ? `\n${log.join("\n")}` : "";
      failures.push(`Seed ${seed}: ${problems.join("; ")}${steps}`);
    }
  }
  expect(failures.slice(0, 5), `${failures.length} of ${RUNS} failed`).toEqual([]);
}, 600_000);
