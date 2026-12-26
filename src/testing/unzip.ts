/** The files of a zip, by the list at its end, each held to its checksum. */
import { crc32, inflateRawSync } from "node:zlib";

export function unzip(zip: Uint8Array): Map<string, string> {
  const b = Buffer.from(zip);
  const out = new Map<string, string>();
  const end = b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  for (let n = b.readUInt16LE(end + 10), at = b.readUInt32LE(end + 16); n > 0; n -= 1) {
    const [name, from] = [b.toString("utf8", at + 46, at + 46 + b.readUInt16LE(at + 28)), b.readUInt32LE(at + 42)];
    const start = from + 30 + b.readUInt16LE(from + 26) + b.readUInt16LE(from + 28);
    const raw = b.subarray(start, start + b.readUInt32LE(at + 20));
    const content = b.readUInt16LE(at + 10) === 8 ? inflateRawSync(raw) : raw;
    if (crc32(content) !== b.readUInt32LE(at + 16)) throw new Error(`${name} is not what the zip says of it`);
    out.set(name, content.toString("utf8"));
    at += 46 + b.readUInt16LE(at + 28) + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32);
  }
  return out;
}
