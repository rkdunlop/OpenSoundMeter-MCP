import { inflateSync, deflateSync, type ZlibOptions } from "node:zlib";
import { RESOURCE_POLICY } from "./resource-policy.js";

export class CompressionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CompressionError";
  }
}

export function qtDecompress(
  compressed: Uint8Array,
  maxDecompressedBytes: number,
  maxCompressedBytes: number
): Buffer {
  if (!Number.isSafeInteger(maxCompressedBytes) || maxCompressedBytes < 0) {
    throw new CompressionError("Maximum compressed size must be a non-negative safe integer");
  }
  if (!Number.isSafeInteger(maxDecompressedBytes) || maxDecompressedBytes < 0) {
    throw new CompressionError("Maximum decompressed size must be a non-negative safe integer");
  }
  if (compressed.length > maxCompressedBytes) {
    throw new CompressionError(`Qt compressed size ${compressed.length} exceeds limit ${maxCompressedBytes}`);
  }
  if (compressed.length < 4) throw new CompressionError("Missing Qt uncompressed-size prefix");
  const bytes = Buffer.isBuffer(compressed) ? compressed : Buffer.from(compressed);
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
    const options = {
      maxOutputLength: maxDecompressedBytes,
      rejectGarbageAfterEnd: true
    } as ZlibOptions & { rejectGarbageAfterEnd: boolean };
    const output = inflateSync(compressedPayload, options);
    if (output.length !== declared) {
      throw new CompressionError(`Qt size mismatch: expected ${declared}, received ${output.length}`);
    }
    return output;
  } catch (error) {
    if (error instanceof CompressionError) throw error;
    throw new CompressionError(error instanceof Error ? error.message : "Qt decompression failed");
  }
}

export function qtCompress(
  uncompressed: Uint8Array,
  maxCompressedBytes = RESOURCE_POLICY.requestData.compressedPayloadBytes,
  maxDecompressedBytes = RESOURCE_POLICY.requestData.decompressedPayloadBytes
): Buffer {
  if (!Number.isSafeInteger(maxCompressedBytes) || maxCompressedBytes < 0 ||
      !Number.isSafeInteger(maxDecompressedBytes) || maxDecompressedBytes < 0) {
    throw new CompressionError("Qt compression limits must be non-negative safe integers");
  }
  const input = Buffer.from(uncompressed);
  if (input.length > maxDecompressedBytes) {
    throw new CompressionError(`Qt decompressed size ${input.length} exceeds limit ${maxDecompressedBytes}`);
  }
  const prefix = Buffer.alloc(4);
  if (input.length > 0xffffffff) throw new CompressionError("Qt decompressed size exceeds unsigned 32-bit length");
  prefix.writeUInt32BE(input.length, 0);
  if (input.length === 0) return prefix;
  const compressed = deflateSync(input);
  if (compressed.length > maxCompressedBytes) {
    throw new CompressionError(`Qt compressed size ${compressed.length} exceeds limit ${maxCompressedBytes}`);
  }
  return Buffer.concat([prefix, compressed]);
}
