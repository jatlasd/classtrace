import { INPUT_LIMITS } from "@/lib/validation/input-limits";

const SUPPORTED_CLIENT_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

/** WebP is smaller, but Safari cannot write it, so iPhones produce JPEG. */
export const DRAFT_PHOTO_TYPES = ["image/webp", "image/jpeg"] as const;

export type DraftPhotoType = (typeof DRAFT_PHOTO_TYPES)[number];

/** A photo ready to review and save. The server re-encodes it on approval. */
export type PhotoDraft = {
  blob: Blob;
  contentType: DraftPhotoType;
  byteSize: number;
  width: number;
  height: number;
};

export type NormalizePhotoResult =
  | { success: true; photo: PhotoDraft }
  | { success: false; error: string };

/** A browser that cannot write the requested type returns a PNG instead. */
async function encodeCanvas(
  canvas: HTMLCanvasElement,
  quality: number
): Promise<{ blob: Blob; contentType: DraftPhotoType } | null> {
  for (const contentType of DRAFT_PHOTO_TYPES) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, contentType, quality)
    );
    if (blob?.type === contentType) return { blob, contentType };
  }
  return null;
}

export async function normalizeEvidencePhoto(
  file: File
): Promise<NormalizePhotoResult> {
  if (
    file.size === 0 ||
    file.size > INPUT_LIMITS.evidencePhotoSourceBytes
  ) {
    return { success: false, error: "Choose a photo smaller than 20 MB." };
  }
  if (!SUPPORTED_CLIENT_IMAGE_TYPES.has(file.type)) {
    return { success: false, error: "Choose a supported still photo." };
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return { success: false, error: "This photo could not be processed." };
  }

  try {
    const sourceLongEdge = Math.max(bitmap.width, bitmap.height);
    if (sourceLongEdge <= 0) {
      return { success: false, error: "This photo could not be processed." };
    }

    let scale = Math.min(
      1,
      INPUT_LIMITS.evidencePhotoLongEdge / sourceLongEdge
    );
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) {
      return { success: false, error: "This photo could not be processed." };
    }

    for (let attempt = 0; attempt < 7; attempt += 1) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      const quality = Math.max(0.42, 0.86 - attempt * 0.08);
      const encoded = await encodeCanvas(canvas, quality);
      if (!encoded) {
        return { success: false, error: "This photo could not be processed." };
      }
      const { blob, contentType } = encoded;
      if (blob.size <= INPUT_LIMITS.evidencePhotoStoredBytes) {
        return {
          success: true,
          photo: {
            blob,
            contentType,
            byteSize: blob.size,
            width: canvas.width,
            height: canvas.height,
          },
        };
      }
      scale *= 0.84;
    }

    return {
      success: false,
      error: "This photo could not be reduced below the 1 MB storage limit.",
    };
  } finally {
    bitmap.close();
  }
}
