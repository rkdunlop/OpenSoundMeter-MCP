import { describe, expect, it } from "vitest";
import { qtCompress, qtDecompress, CompressionError } from "../../src/protocol/compression.js";

describe("Qt compression", () => {
  it("round-trips JSON with a big-endian Qt size prefix", () => {
    const plain = Buffer.from('{"api":"Open Sound Meter"}', "utf8");
    const compressed = qtCompress(plain);
    expect(compressed.readUInt32BE(0)).toBe(plain.length);
    expect(qtDecompress(compressed).toString("utf8")).toBe(plain.toString("utf8"));
  });

  it("supports an empty Qt payload", () => {
    expect(qtDecompress(Buffer.alloc(4)).length).toBe(0);
    expect(() => qtDecompress(Buffer.from([0, 0, 0, 1]))).toThrow("Invalid empty Qt payload");
    expect(qtCompress(Buffer.alloc(0)).readUInt32BE(0)).toBe(0);
  });

  it("rejects a size mismatch and oversized declarations", () => {
    const compressed = qtCompress(Buffer.from("abc"));
    expect(() => qtDecompress(compressed, 2)).toThrow(CompressionError);
    const bad = Buffer.from(compressed);
    bad.writeUInt32BE(4, 0);
    expect(() => qtDecompress(bad)).toThrow("Qt size mismatch");
  });

  it("rejects missing, truncated, invalid, and trailing payload data", () => {
    expect(() => qtDecompress(Buffer.alloc(0))).toThrow(CompressionError);
    expect(() => qtDecompress(Buffer.from([0, 0, 0]))).toThrow(CompressionError);
    expect(() => qtDecompress(Buffer.from([3, 0, 0, 0, 1, 2, 3]))).toThrow(CompressionError);
    const compressed = qtCompress(Buffer.from("abc"));
    const trailing = Buffer.concat([compressed, Buffer.from([1, 2, 3])]);
    expect(() => qtDecompress(trailing)).toThrow(CompressionError);
  });

  it("rejects corrupted zlib and size declarations", () => {
    expect(() => qtDecompress(Buffer.from([0, 0, 0, 8, 1, 2, 3, 4]))).toThrow(CompressionError);
    const valid = qtCompress(Buffer.from("size mismatch"));
    valid.writeUInt32BE(valid.length + 100, 0);
    expect(() => qtDecompress(valid)).toThrow(CompressionError);
    const zero = qtCompress(Buffer.from("not empty"));
    zero.writeUInt32BE(0, 0);
    expect(() => qtDecompress(zero)).toThrow(CompressionError);
    expect(() => qtDecompress(qtCompress(Buffer.from("ok")), 1)).toThrow(CompressionError);
  });

  it("bounds compressed input and resource parameters", () => {
    const compressed = qtCompress(Buffer.from("abc"));
    expect(() => qtDecompress(compressed, 100, 2)).toThrow("compressed size");
    expect(() => qtDecompress(compressed, -1)).toThrow("Maximum decompressed");
    expect(() => qtDecompress(compressed, 100, -1)).toThrow("Maximum compressed");
  });
});
