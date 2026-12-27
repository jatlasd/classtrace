import { describe, expect, it } from "vitest";
import {
  createDraftCode,
  deriveDraftKey,
  formatDraftCode,
  readDraftCode,
} from "@/lib/drafts/draft-code";

const CODE = "7K3M9QXT2B4HWZ0R";

describe("draft code", () => {
  it("is random, and easy to copy by eye", () => {
    const codes = Array.from({ length: 200 }, createDraftCode);
    expect(new Set(codes).size).toBe(200);
    for (const code of codes) expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{16}$/);
    // Every character of the alphabet turns up, so none was left out.
    expect(new Set(codes.join("")).size).toBe(32);
    expect(formatDraftCode(CODE)).toBe("7K3M-9QXT-2B4H-WZ0R");
  });

  it.each([
    ["as shown", "7K3M-9QXT-2B4H-WZ0R"],
    ["in lower case with spaces", " 7k3m 9qxt 2b4h wz0r "],
    ["with a letter O and a long dash", "7K3M–9QXT–2B4H–WZOR"],
  ])("can be typed %s", (_, typed) => {
    expect(readDraftCode(typed)).toBe(CODE);
  });

  it.each([
    ["nothing", ""],
    ["too few characters", "7K3M-9QXT-2B4H-WZ0"],
    ["too many characters", "7K3M-9QXT-2B4H-WZ0R-1"],
    ["a character that is never used", "7K3M-9QXT-2B4H-WZ0U"],
  ])("refuses %s", (_, typed) => {
    expect(readDraftCode(typed)).toBeNull();
  });
});

describe("draft key", () => {
  it("is the same on every device, for one code in one workspace", async () => {
    const [phone, laptop, otherTeacher, otherCode] = await Promise.all([
      deriveDraftKey(CODE, "workspace_a"),
      deriveDraftKey(CODE, "workspace_a"),
      deriveDraftKey(CODE, "workspace_b"),
      deriveDraftKey("7K3M9QXT2B4HWZ0S", "workspace_a"),
    ]);
    // Computed separately in Python. A different result would lock every draft.
    expect(phone.id).toBe("60bece6943bcf31cee1edf378a431f47");
    expect(laptop.id).toBe(phone.id);
    expect(new Set([phone.id, otherTeacher.id, otherCode.id]).size).toBe(3);
  });

  it("cannot be read out of the browser", async () => {
    const { cryptoKey } = await deriveDraftKey(CODE, "workspace_a");
    expect(cryptoKey.extractable).toBe(false);
    await expect(crypto.subtle.exportKey("raw", cryptoKey)).rejects.toThrow();
  });
});
