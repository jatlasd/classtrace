import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

import { zip } from "./zip";

describe("ZIP writer", () => {
  it.each(["../a.txt", "/absolute.csv", "photos/../a.webp", "photos\\a.webp"])(
    "rejects unsafe archive paths (%s)",
    async (path) => {
      async function* entries() {
        yield { path, data: Buffer.alloc(1) };
      }
      await expect(zip(entries(), new Date()).next()).rejects.toThrow("Invalid ZIP entry");
    }
  );

  it("uses ZIP64 when the entry count exceeds the classic limit", async () => {
    const count = 65536;
    async function* entries() {
      const data = Buffer.alloc(1);
      for (let index = 0; index < count; index++) {
        yield { path: `photos/${index}.webp`, data };
      }
    }
    let size = 0;
    let chunks = 0;
    const tail: Buffer[] = [];
    for await (const part of zip(entries(), new Date())) {
      if (++chunks > count * 3) tail.push(Buffer.from(part));
      else size += part.length;
    }
    const [end, locator, classic] = tail;
    expect(end.readUInt32LE()).toBe(0x06064b50);
    expect(end.readBigUInt64LE(32)).toBe(BigInt(count));
    expect(locator.readUInt32LE()).toBe(0x07064b50);
    expect(locator.readBigUInt64LE(8)).toBe(BigInt(size));
    expect(classic.readUInt16LE(10)).toBe(65535);
  });
});
