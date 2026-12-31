import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { deriveDraftKey, type DraftKey } from "@/lib/drafts/draft-code";
import {
  createDraftContent,
  DRAFT_FORMAT,
  type DraftContent,
} from "@/lib/drafts/draft-content";
import firstFormat from "@/lib/drafts/draft-format-1.fixture.json";
import {
  openDraft,
  openPhoto,
  sealDraft,
  sealPhoto,
} from "@/lib/drafts/sealed-draft";
import {
  isSealedDraft,
  isSealedPhoto,
  type SealedDraft,
  type SealedPhoto,
} from "@/lib/drafts/sealed-form";
import type { PhotoDraft } from "@/lib/evidence/normalize-evidence-photo";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

const content = {
  ...createDraftContent({
    rawNote: "@Mary solved “both” fractions 🙂 #math",
    capturedAt: new Date(2026, 11, 26, 9).getTime(),
    rosterStudentId: "student_mary",
    photoId: "photo_1",
  }),
  corrections: { topic: "fractions" },
};
const draft = { workspaceId: "workspace_a", draftId: "draft_1" };
const photoOf = { ...draft, photoId: "photo_1" };
const photo: PhotoDraft = {
  // A line break in the image must not be taken for the end of its details.
  blob: new Blob([new Uint8Array([0xff, 0xd8, 0x0a, 1, 2, 3])], {
    type: "image/jpeg",
  }),
  contentType: "image/jpeg",
  byteSize: 6,
  width: 320,
  height: 240,
};

let key: DraftKey;
let otherKey: DraftKey;

beforeAll(async () => {
  [key, otherKey] = await Promise.all([
    deriveDraftKey("7K3M9QXT2B4HWZ0R", "workspace_a"),
    deriveDraftKey("7K3M9QXT2B4HWZ0S", "workspace_a"),
  ]);
});

describe("a sealed draft", () => {
  it("opens to exactly what was sealed", async () => {
    const sealed = await sealDraft(key, draft, content);
    expect(isSealedDraft(sealed)).toBe(true);
    expect(await openDraft(key, draft, sealed)).toEqual(content);
  });

  it("holds the longest draft a teacher can write within the request limit", async () => {
    const longest = {
      ...content,
      rawNote: "a".repeat(INPUT_LIMITS.draftNote),
      evidenceNote: "b".repeat(INPUT_LIMITS.draftNote),
      reading: {
        note: "c".repeat(INPUT_LIMITS.draftNote),
        tags: "d".repeat(INPUT_LIMITS.draftField),
      },
      corrections: { topic: "e".repeat(INPUT_LIMITS.draftField) },
    };
    const sealed = await sealDraft(key, draft, longest);
    expect(sealed.length).toBeLessThan(INPUT_LIMITS.draftRequestJson);
    expect(await openDraft(key, draft, sealed)).toEqual(longest);
  });

  it("never looks the same twice and hides how much was written", async () => {
    const [first, second, longer] = await Promise.all([
      sealDraft(key, draft, content),
      sealDraft(key, draft, content),
      sealDraft(key, draft, { ...content, evidenceNote: "a".repeat(900) }),
    ]);
    expect(first).not.toBe(second);
    expect(longer.length).toBe(first.length);
  });

  it("opens for nobody else, nowhere else, and not after a change", async () => {
    const sealed = await sealDraft(key, draft, content);
    const changed = `${sealed.slice(0, 40)}${sealed[40] === "A" ? "B" : "A"}${sealed.slice(41)}`;
    for (const attempt of [
      openDraft(otherKey, draft, sealed),
      openDraft(key, { ...draft, draftId: "draft_2" }, sealed),
      openDraft(key, { ...draft, workspaceId: "workspace_b" }, sealed),
      openDraft(key, draft, changed as SealedDraft),
      openDraft(key, draft, "v1.!" as SealedDraft),
    ]) {
      expect(await attempt).toBeNull();
    }
  });
});

/**
 * Sealed by the release that first synced drafts. A draft lives for seven days
 * and a draft code for good, so these must open in every later release. Never
 * regenerate the file to make this pass: teachers' drafts would stop opening.
 */
describe("what an earlier release sealed", () => {
  const { workspaceId, draftId } = firstFormat;

  it("still opens with the same code, exactly as it was", async () => {
    const heldKey = await deriveDraftKey(firstFormat.code, workspaceId);
    expect(heldKey.id).toBe(firstFormat.keyId);
    expect(isSealedDraft(firstFormat.sealedDraft)).toBe(true);
    expect(
      await openDraft(
        heldKey,
        { workspaceId, draftId },
        firstFormat.sealedDraft as SealedDraft
      )
    ).toEqual(firstFormat.content);

    const sealedPhoto = Uint8Array.from(
      Buffer.from(firstFormat.sealedPhoto, "base64")
    );
    expect(isSealedPhoto(sealedPhoto)).toBe(true);
    const { bytes, ...details } = firstFormat.photo;
    const opened = await openPhoto(
      heldKey,
      { workspaceId, draftId, photoId: firstFormat.content.photoId },
      sealedPhoto as SealedPhoto
    );
    expect(opened).toMatchObject(details);
    expect(Buffer.from(await opened!.blob.arrayBuffer()).toString("base64")).toBe(
      bytes
    );
  });
});

it("does not open a newer release's draft as if it had read all of it", async () => {
  const newer = { ...content, format: DRAFT_FORMAT + 1, setting: "small group" };
  const sealed = await sealDraft(key, draft, newer as DraftContent);
  expect(await openDraft(key, draft, sealed)).toBeNull();
});

describe("a sealed photo", () => {
  it("opens to the same photo", async () => {
    const sealed = await sealPhoto(key, photoOf, photo);
    expect(isSealedPhoto(sealed)).toBe(true);
    const opened = await openPhoto(key, photoOf, sealed);
    expect(opened).toMatchObject({
      contentType: "image/jpeg",
      byteSize: 6,
      width: 320,
      height: 240,
      blob: { type: "image/jpeg" },
    });
    expect(await opened!.blob.arrayBuffer()).toEqual(
      await photo.blob.arrayBuffer()
    );
  });

  it.each([
    ["a small photo", 6, 64 * 1024],
    ["one a little larger", 60_000, 64 * 1024],
    ["one past that", 70_000, 128 * 1024],
    ["the largest that is accepted", INPUT_LIMITS.evidencePhotoStoredBytes, null],
  ])("is padded, so the size of %s says little", async (_case, byteSize, plain) => {
    const blob = new Blob([new Uint8Array(byteSize).fill(7)], { type: "image/jpeg" });
    const sealed = await sealPhoto(key, photoOf, { ...photo, blob, byteSize });
    expect(sealed.byteLength).toBe(
      plain ? plain + 1 + 12 + 16 : INPUT_LIMITS.sealedPhotoBytes
    );
    const opened = await openPhoto(key, photoOf, sealed);
    expect(opened).toMatchObject({ byteSize, width: 320, height: 240 });
    expect(new Uint8Array(await opened!.blob.arrayBuffer()).every((byte) => byte === 7)).toBe(true);
  });

  it("opens only as the photo it was, for its own draft", async () => {
    const sealed = await sealPhoto(key, photoOf, photo);
    for (const attempt of [
      openPhoto(otherKey, photoOf, sealed),
      openPhoto(key, { ...photoOf, draftId: "draft_2" }, sealed),
      openPhoto(key, { ...photoOf, photoId: "photo_2" }, sealed),
      openPhoto(key, photoOf, sealed.slice(0, 40) as SealedPhoto),
    ]) {
      expect(await attempt).toBeNull();
    }
  });
});

describe("the sealed form", () => {
  it.each([
    ["a readable draft", JSON.stringify(content)],
    ["an encoded but readable draft", `v1.${btoa("Mary solved it").replaceAll("=", "")}`],
    ["an unknown version", `v2.${"A".repeat(2_768)}`],
    ["nothing", ""],
    ["something that is not text", { rawNote: "Mary" }],
  ])("is not %s", (_, value) => {
    expect(isSealedDraft(value)).toBe(false);
  });

  it.each([
    ["JPEG", [0xff, 0xd8, 0xff, 0xe0]],
    ["PNG", [0x89, 0x50, 0x4e, 0x47]],
    ["WebP", [0x52, 0x49, 0x46, 0x46]],
    ["AVIF", [0x00, 0x00, 0x00, 0x20]],
  ])("is not a readable %s", (_, start) => {
    const bytes = new Uint8Array(100);
    bytes.set(start);
    expect(isSealedPhoto(bytes)).toBe(false);
  });
});

it.each(["draft-code", "draft-content", "sealed-draft"])(
  "keeps %s out of server code, which fails the build",
  (name) => {
    const source = readFileSync(new URL(`./${name}.ts`, import.meta.url), "utf8");
    expect(source).toMatch(/^import "client-only";/m);
  }
);
