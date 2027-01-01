/**
 * What an encrypted draft looks like from outside. The server knows this shape
 * and nothing else, so it can refuse anything that is not sealed. Only
 * `sealed-draft.ts` can make or open one.
 */
declare const SEALED: unique symbol;

export type SealedDraft = string & { readonly [SEALED]: "draft" };
export type SealedPhoto = Uint8Array<ArrayBuffer> & {
  readonly [SEALED]: "photo";
};

export const SEALED_DRAFT_PREFIX = "v1.";
export const SEALED_PHOTO_VERSION = 1;
export const NONCE_BYTES = 12;
export const TAG_BYTES = 16;
/** Drafts are padded to a multiple of this, so their size says little. */
export const PADDING_BYTES = 2_048;
/** The same for photos, so one given to two students does not match by size. */
export const PHOTO_PADDING_BYTES = 64 * 1024;

export function isSealedDraft(value: unknown): value is SealedDraft {
  if (typeof value !== "string" || !/^v1\.[A-Za-z0-9_-]+$/.test(value)) {
    return false;
  }
  const encodedLength = value.length - SEALED_DRAFT_PREFIX.length;
  const paddedBytes =
    Math.floor((encodedLength * 3) / 4) - NONCE_BYTES - TAG_BYTES;
  return paddedBytes > 0 && paddedBytes % PADDING_BYTES === 0;
}

/** Every image format starts with a different byte, so a bare photo is refused. */
export function isSealedPhoto(
  bytes: Uint8Array<ArrayBuffer>
): bytes is SealedPhoto {
  return (
    bytes[0] === SEALED_PHOTO_VERSION &&
    bytes.byteLength > 1 + NONCE_BYTES + TAG_BYTES
  );
}
