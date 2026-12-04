import { inflateSync, deflateSync } from "node:zlib";

export class CompressionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CompressionError";
  }
}

export function qtDecompress(
  compressed: Uint8Array,
  maxDecompressedBytes = 16 * 1024 * 1024
): Buffer {
  if (compressed.length < 4) throw new CompressionError("Missing Qt uncompressed-size prefix");
  const bytes = Buffer.from(compressed);
  const declared = bytes.readUInt32BE(0);
  if (declared > maxDecompressedBytes) {
    throw new CompressionError(`Qt decompressed size ${declared} exceeds limit ${maxDecompressedBytes}`);
  }
  if (bytes.length === 4) {
    if (declared !== 0) throw new CompressionError("Invalid empty Qt payload");
    return Buffer.alloc(0);
  }
  try {
    const compressedPayload = bytes.subarray(4);
    let output: Buffer | null = null;
    let consumedLength = -1;
    for (let end = 0; end <= compressedPayload.length; end++) {
      try {
        const candidate = inflateSync(compressedPayload.subarray(0, end), {
          maxOutputLength: maxDecompressedBytes
        });
        if (candidate.length === declared || end === compressedPayload.length) {
          output = candidate;
          consumedLength = end;
          break;
        }
      } catch {
        // Continue until the complete zlib stream boundary is found.
      }
    }
    if (output === null) {
      throw new CompressionError("Invalid zlib payload");
    }
    if (consumedLength !== compressedPayload.length) {
      throw new CompressionError("Unexpected trailing compressed data");
    }
    if (output.length !== declared) {
      throw new CompressionError(`Qt size mismatch: expected ${declared}, received ${output.length}`);
    }
    return output;
  } catch (error) {
    if (error instanceof CompressionError) throw error;
    throw new CompressionError(error instanceof Error ? error.message : "Qt decompression failed");
  }
}

export function qtCompress(uncompressed: Uint8Array): Buffer {
  const input = Buffer.from(uncompressed);
  const prefix = Buffer.alloc(4);
  prefix.writeUInt32BE(input.length, 0);
  if (input.length === 0) return prefix;
  return Buffer.concat([prefix, deflateSync(input)]);
}
