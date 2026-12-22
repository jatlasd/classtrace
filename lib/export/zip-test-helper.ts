import { crc32 } from "node:zlib";
import { expect } from "vitest";

// Read through the central directory, checking each referenced local entry.
export function unzip(bytes: Buffer) {
  const end = bytes.length - 22;
  expect(bytes.readUInt32LE(end)).toBe(0x06054b50);
  let cursor = bytes.readUInt32LE(end + 16);
  expect(cursor + bytes.readUInt32LE(end + 12)).toBe(end);
  const files = new Map<string, Buffer>();
  while (cursor < end) {
    expect(bytes.readUInt32LE(cursor)).toBe(0x02014b50);
    const local = bytes.readUInt32LE(cursor + 42);
    expect(bytes.readUInt32LE(local)).toBe(0x04034b50);
    const length = bytes.readUInt16LE(cursor + 28);
    const path = bytes.toString("utf8", cursor + 46, cursor + 46 + length);
    expect(bytes.toString("utf8", local + 30, local + 30 + length)).toBe(path);
    const start = local + 30 + length;
    const data = bytes.subarray(start, start + bytes.readUInt32LE(cursor + 24));
    expect(crc32(data)).toBe(bytes.readUInt32LE(cursor + 16));
    files.set(path, data);
    cursor += 46 + length;
  }
  expect(files.size).toBe(bytes.readUInt16LE(end + 10));
  return files;
}
