import "server-only";

import { crc32 } from "node:zlib";

type Entry = { path: string; data: Uint8Array };

const MAX_OFFSET = 0xffffffff;
const MAX_ENTRIES = 0xffff;

// ZIP STORE. Only the directory stays in memory across entries. Individual
// files fit in 32 bits, but the combined photo archive may need ZIP64 offsets.
export async function* zip(entries: AsyncIterable<Entry>, date: Date) {
  const directory: Buffer[] = [];
  let offset = 0;
  for await (const { path, data } of entries) {
    if (!/^(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.[a-z0-9]+$/i.test(path) || data.length >= MAX_OFFSET) {
      throw new Error("Invalid ZIP entry.");
    }
    const name = Buffer.from(path);
    const local = Buffer.alloc(30 + name.length);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(
      (date.getUTCHours() << 11) | (date.getUTCMinutes() << 5) | (date.getUTCSeconds() >> 1),
      10
    );
    local.writeUInt16LE(
      ((date.getUTCFullYear() - 1980) << 9) | ((date.getUTCMonth() + 1) << 5) | date.getUTCDate(),
      12
    );
    local.writeUInt32LE(crc32(data), 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    name.copy(local, 30);

    const extraSize = offset >= MAX_OFFSET ? 12 : 0;
    const central = Buffer.alloc(46 + name.length + extraSize);
    central.writeUInt32LE(0x02014b50);
    central.writeUInt16LE(45, 4);
    local.copy(central, 6, 4, 28);
    central.writeUInt16LE(extraSize, 30);
    central.writeUInt32LE(Math.min(offset, MAX_OFFSET), 42);
    name.copy(central, 46);
    if (extraSize) {
      central.writeUInt16LE(45, 6);
      const extra = central.subarray(46 + name.length);
      extra.writeUInt16LE(1); // ZIP64 extended information
      extra.writeUInt16LE(8, 2);
      extra.writeBigUInt64LE(BigInt(offset), 4);
    }
    directory.push(central);
    offset += local.length + data.length;
    yield local;
    yield data;
  }

  let size = 0;
  for (const header of directory) {
    size += header.length;
    yield header;
  }
  const count = directory.length;
  if (count >= MAX_ENTRIES || offset >= MAX_OFFSET || size >= MAX_OFFSET) {
    const end64 = Buffer.alloc(56);
    end64.writeUInt32LE(0x06064b50);
    end64.writeBigUInt64LE(BigInt(44), 4);
    end64.writeUInt16LE(45, 12);
    end64.writeUInt16LE(45, 14);
    end64.writeBigUInt64LE(BigInt(count), 24);
    end64.writeBigUInt64LE(BigInt(count), 32);
    end64.writeBigUInt64LE(BigInt(size), 40);
    end64.writeBigUInt64LE(BigInt(offset), 48);
    yield end64;

    const locator = Buffer.alloc(20);
    locator.writeUInt32LE(0x07064b50);
    locator.writeBigUInt64LE(BigInt(offset + size), 8);
    locator.writeUInt32LE(1, 16);
    yield locator;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(Math.min(count, MAX_ENTRIES), 8);
  end.writeUInt16LE(Math.min(count, MAX_ENTRIES), 10);
  end.writeUInt32LE(Math.min(size, MAX_OFFSET), 12);
  end.writeUInt32LE(Math.min(offset, MAX_OFFSET), 16);
  yield end;
}
