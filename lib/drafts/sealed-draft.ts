import "client-only";

import type { DraftKey } from "@/lib/drafts/draft-code";
import {
  DRAFT_FORMAT,
  parseDraftContent,
  type DraftContent,
} from "@/lib/drafts/draft-content";
import {
  NONCE_BYTES,
  PADDING_BYTES,
  PHOTO_PADDING_BYTES,
  SEALED_DRAFT_PREFIX,
  SEALED_PHOTO_VERSION,
  TAG_BYTES,
  type SealedDraft,
  type SealedPhoto,
} from "@/lib/drafts/sealed-form";
import {
  DRAFT_PHOTO_TYPES,
  type PhotoDraft,
} from "@/lib/evidence/normalize-evidence-photo";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";
import { isObject } from "@/lib/validation/is-object";

/**
 * The only way a draft or its photo leaves a device before approval. Everything
 * the network code accepts was made here, with a key the server never receives.
 */

type Bytes = Uint8Array<ArrayBuffer>;

/** Names what was sealed, so the server cannot pass one thing off as another. */
type Label = ["draft" | "photo", ...ids: string[]];

const SPACE = 0x20;
const LINE_END = 0x0a;

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

function algorithm(nonce: Bytes, label: Label) {
  return {
    name: "AES-GCM",
    iv: nonce,
    additionalData: encoder.encode(JSON.stringify(["classtrace", ...label])),
  };
}

/** Returns the nonce followed by the ciphertext, after `prefix`. */
async function seal(
  { cryptoKey }: DraftKey,
  label: Label,
  plain: Bytes,
  prefix: number[] = []
): Promise<Bytes> {
  const nonce = crypto.getRandomValues(new Uint8Array(NONCE_BYTES));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(algorithm(nonce, label), cryptoKey, plain)
  );
  const sealed = new Uint8Array(
    prefix.length + nonce.length + ciphertext.length
  );
  sealed.set(prefix);
  sealed.set(nonce, prefix.length);
  sealed.set(ciphertext, prefix.length + nonce.length);
  return sealed;
}

async function open(
  { cryptoKey }: DraftKey,
  label: Label,
  sealed: Bytes
): Promise<Bytes> {
  return new Uint8Array(
    await crypto.subtle.decrypt(
      algorithm(sealed.slice(0, NONCE_BYTES), label),
      cryptoKey,
      sealed.subarray(NONCE_BYTES)
    )
  );
}

function toBase64Url(bytes: Bytes): string {
  let binary = "";
  for (let start = 0; start < bytes.length; start += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  }
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

function fromBase64Url(text: string): Bytes {
  const binary = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

type DraftReference = { workspaceId: string; draftId: string };
type PhotoReference = DraftReference & { photoId: string };

export async function sealDraft(
  key: DraftKey,
  { workspaceId, draftId }: DraftReference,
  content: DraftContent
): Promise<SealedDraft> {
  const text = encoder.encode(
    JSON.stringify({ format: DRAFT_FORMAT, ...content })
  );
  const padded = new Uint8Array(
    Math.ceil(text.length / PADDING_BYTES) * PADDING_BYTES
  ).fill(SPACE);
  padded.set(text);
  const sealed = await seal(key, ["draft", workspaceId, draftId], padded);
  return `${SEALED_DRAFT_PREFIX}${toBase64Url(sealed)}` as SealedDraft;
}

/**
 * Null when the key does not fit, the draft was tampered with, or a newer
 * release saved it in a form this one does not know.
 */
export async function openDraft(
  key: DraftKey,
  { workspaceId, draftId }: DraftReference,
  sealed: SealedDraft
): Promise<DraftContent | null> {
  try {
    const text = await open(
      key,
      ["draft", workspaceId, draftId],
      fromBase64Url(sealed.slice(SEALED_DRAFT_PREFIX.length))
    );
    return parseDraftContent(JSON.parse(decoder.decode(text)));
  } catch {
    return null;
  }
}

const MAX_PHOTO_PLAIN_BYTES =
  INPUT_LIMITS.sealedPhotoBytes - 1 - NONCE_BYTES - TAG_BYTES;

/**
 * The photo's type and size travel inside, on a line before its bytes. Spaces
 * at the end of that line pad the whole, which every release can read.
 */
export async function sealPhoto(
  key: DraftKey,
  { workspaceId, draftId, photoId }: PhotoReference,
  { blob, contentType, width, height }: PhotoDraft
): Promise<SealedPhoto> {
  const details = JSON.stringify({ contentType, width, height });
  const size = details.length + 1 + blob.size;
  const paddedSize = Math.min(
    Math.ceil(size / PHOTO_PADDING_BYTES) * PHOTO_PADDING_BYTES,
    MAX_PHOTO_PLAIN_BYTES
  );
  const padding = " ".repeat(Math.max(0, paddedSize - size));
  const plain = new Uint8Array(
    await new Blob([`${details}${padding}\n`, blob]).arrayBuffer()
  );
  return (await seal(key, ["photo", workspaceId, draftId, photoId], plain, [
    SEALED_PHOTO_VERSION,
  ])) as SealedPhoto;
}

export async function openPhoto(
  key: DraftKey,
  { workspaceId, draftId, photoId }: PhotoReference,
  sealed: SealedPhoto
): Promise<PhotoDraft | null> {
  try {
    const plain = await open(
      key,
      ["photo", workspaceId, draftId, photoId],
      sealed.subarray(1)
    );
    const lineEnd = plain.indexOf(LINE_END);
    const details: unknown = JSON.parse(
      decoder.decode(plain.subarray(0, lineEnd))
    );
    if (!isObject(details)) return null;
    const { width, height } = details;
    const contentType = DRAFT_PHOTO_TYPES.find(
      (type) => type === details.contentType
    );
    if (!contentType || typeof width !== "number" || typeof height !== "number") {
      return null;
    }
    const blob = new Blob([plain.subarray(lineEnd + 1)], { type: contentType });
    return { blob, contentType, byteSize: blob.size, width, height };
  } catch {
    return null;
  }
}
