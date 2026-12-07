import { describe, expect, it } from "vitest";
import { qtCompress, qtDecompress, CompressionError } from "../../src/protocol/compression.js";
import { RESOURCE_POLICY } from "../../src/protocol/resource-policy.js";

const decompressionLimit = RESOURCE_POLICY.requestData.decompressedPayloadBytes;
const compressionLimit = RESOURCE_POLICY.requestData.compressedPayloadBytes;

describe("Qt compression", () => {
  it("round-trips JSON with a big-endian Qt size prefix", () => {
    const plain = Buffer.from('{"api":"Open Sound Meter"}', "utf8");
    const compressed = qtCompress(plain);
    expect(compressed.readUInt32BE(0)).toBe(plain.length);
    expect(qtDecompress(compressed, decompressionLimit, compressionLimit).toString("utf8")).toBe(plain.toString("utf8"));
  });

  it("supports an empty Qt payload", () => {
    expect(qtDecompress(Buffer.alloc(4), decompressionLimit, compressionLimit).length).toBe(0);
    expect(() => qtDecompress(Buffer.from([0, 0, 0, 1]), decompressionLimit, compressionLimit)).toThrow("Invalid empty Qt payload");
    expect(qtCompress(Buffer.alloc(0)).readUInt32BE(0)).toBe(0);
  });

  it("rejects a size mismatch and oversized declarations", () => {
    const compressed = qtCompress(Buffer.from("abc"));
    expect(() => qtDecompress(compressed, 2, compressionLimit)).toThrow(CompressionError);
    const bad = Buffer.from(compressed);
    bad.writeUInt32BE(4, 0);
    expect(() => qtDecompress(bad, decompressionLimit, compressionLimit)).toThrow("Qt size mismatch");
  });

  it("rejects missing, truncated, invalid, and trailing payload data", () => {
    expect(() => qtDecompress(Buffer.alloc(0), decompressionLimit, compressionLimit)).toThrow(CompressionError);
    expect(() => qtDecompress(Buffer.from([0, 0, 0]), decompressionLimit, compressionLimit)).toThrow(CompressionError);
    expect(() => qtDecompress(Buffer.from([3, 0, 0, 0, 1, 2, 3]), decompressionLimit, compressionLimit)).toThrow(CompressionError);
    const compressed = qtCompress(Buffer.from("abc"));
    const trailing = Buffer.concat([compressed, Buffer.from([1, 2, 3])]);
    expect(() => qtDecompress(trailing, decompressionLimit, compressionLimit)).toThrow(CompressionError);
  });

  it("rejects corrupted zlib and size declarations", () => {
    expect(() => qtDecompress(Buffer.from([0, 0, 0, 8, 1, 2, 3, 4]), decompressionLimit, compressionLimit)).toThrow(CompressionError);
    const valid = qtCompress(Buffer.from("size mismatch"));
    valid.writeUInt32BE(valid.length + 100, 0);
    expect(() => qtDecompress(valid, decompressionLimit, compressionLimit)).toThrow(CompressionError);
    const zero = qtCompress(Buffer.from("not empty"));
    zero.writeUInt32BE(0, 0);
    expect(() => qtDecompress(zero, decompressionLimit, compressionLimit)).toThrow(CompressionError);
    expect(() => qtDecompress(qtCompress(Buffer.from("ok")), 1, compressionLimit)).toThrow(CompressionError);
  });

  it("bounds compressed input and resource parameters", () => {
    const compressed = qtCompress(Buffer.from("abc"));
    expect(() => qtDecompress(compressed, 100, 2)).toThrow("compressed size");
    expect(() => qtDecompress(compressed, -1, compressionLimit)).toThrow("Maximum decompressed");
    expect(() => qtDecompress(compressed, 100, -1)).toThrow("Maximum compressed");
  });
});
