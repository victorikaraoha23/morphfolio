import "server-only";

import { gzipSync } from "node:zlib";

const BLOCK_SIZE = 512;
const MAX_UNCOMPRESSED_BYTES = 10 * 1024 * 1024;

function writeOctal(buffer: Buffer, offset: number, length: number, value: number) {
  const encoded = value.toString(8).padStart(length - 1, "0") + "\0";
  buffer.write(encoded, offset, length, "ascii");
}

function createTarHeader(path: string, size: number): Buffer {
  if (!/^[a-zA-Z0-9._/-]{1,100}$/.test(path) || path.startsWith("/") || path.split("/").includes("..")) {
    throw new TypeError("Export contains an invalid archive path.");
  }

  const header = Buffer.alloc(BLOCK_SIZE);
  header.write(path, 0, 100, "ascii");
  writeOctal(header, 100, 8, 0o644);
  writeOctal(header, 108, 8, 0);
  writeOctal(header, 116, 8, 0);
  writeOctal(header, 124, 12, size);
  writeOctal(header, 136, 12, 0);
  header.fill(0x20, 148, 156);
  header[156] = 0x30;
  header.write("ustar\0", 257, 6, "ascii");
  header.write("00", 263, 2, "ascii");
  let checksum = 0;
  for (const byte of header) checksum += byte;
  header.write(checksum.toString(8).padStart(6, "0") + "\0 ", 148, 8, "ascii");
  return header;
}

export function createPortfolioTarGzip(files: Record<string, string>): Buffer {
  const entries = Object.entries(files);
  if (!entries.length || entries.length > 100) {
    throw new TypeError("Export must contain between 1 and 100 files.");
  }

  let totalBytes = 0;
  const chunks: Buffer[] = [];
  for (const [path, content] of entries) {
    const body = Buffer.from(content, "utf8");
    totalBytes += body.byteLength;
    if (totalBytes > MAX_UNCOMPRESSED_BYTES) {
      throw new RangeError("Portfolio export exceeds the 10 MB limit.");
    }
    chunks.push(createTarHeader(path, body.byteLength), body);
    const remainder = body.byteLength % BLOCK_SIZE;
    if (remainder) chunks.push(Buffer.alloc(BLOCK_SIZE - remainder));
  }
  chunks.push(Buffer.alloc(BLOCK_SIZE * 2));
  return gzipSync(Buffer.concat(chunks), { level: 9, mtime: 0 });
}
