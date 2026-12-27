// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { normalizeEvidencePhoto } from "./normalize-evidence-photo";

describe("normalizeEvidencePhoto", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("normalizes a still photo locally and rejects source limits before decoding", async () => {
    const close = vi.fn();
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn().mockResolvedValue({ width: 4_096, height: 2_048, close })
    );
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({
        fillStyle: "",
        fillRect: vi.fn(),
        drawImage: vi.fn(),
      }),
      toBlob: (callback: BlobCallback) =>
        callback(new Blob([new Uint8Array([1, 2, 3])], { type: "image/webp" })),
    };
    const createElement = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation((tagName) =>
      tagName === "canvas"
        ? (canvas as unknown as HTMLCanvasElement)
        : createElement(tagName)
    );

    const result = await normalizeEvidencePhoto(
      new File([new Uint8Array([1])], "ignored-name.jpg", {
        type: "image/jpeg",
      })
    );
    expect(result).toMatchObject({
      success: true,
      photo: { contentType: "image/webp", width: 2_048, height: 1_024 },
    });
    expect(createImageBitmap).toHaveBeenCalledWith(expect.any(File), {
      imageOrientation: "from-image",
    });
    expect(close).toHaveBeenCalledOnce();

    const oversized = new File([new Uint8Array([1])], "large.jpg", {
      type: "image/jpeg",
    });
    Object.defineProperty(oversized, "size", { value: 20 * 1024 * 1024 + 1 });
    await expect(normalizeEvidencePhoto(oversized)).resolves.toMatchObject({
      success: false,
    });
    expect(createImageBitmap).toHaveBeenCalledOnce();
    await expect(
      normalizeEvidencePhoto(
        new File([new Uint8Array([1])], "notes.pdf", {
          type: "application/pdf",
        })
      )
    ).resolves.toMatchObject({ success: false });
    await expect(
      normalizeEvidencePhoto(
        new File([new Uint8Array([1])], "camera.heic", {
          type: "image/heic",
        })
      )
    ).resolves.toMatchObject({ success: false });
    expect(createImageBitmap).toHaveBeenCalledOnce();
  });
});
