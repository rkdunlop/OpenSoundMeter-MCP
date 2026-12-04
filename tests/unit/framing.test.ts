import { describe, expect, it } from "vitest";
import { encodeFrame, FrameAccumulator, PayloadLimitError } from "../../src/protocol/framing.js";

describe("TCP framing", () => {
  it("uses a little-endian four-byte payload length", () => {
    const frame = encodeFrame(Buffer.from("abc"));
    expect(frame.readInt32LE(0)).toBe(3);
    expect(frame.subarray(4).toString()).toBe("abc");
  });

  it("handles fragmented headers and payloads", () => {
    const accumulator = new FrameAccumulator();
    const frame = encodeFrame(Buffer.from("hello"));
    expect(accumulator.push(frame.subarray(0, 2))).toEqual([]);
    expect(accumulator.push(frame.subarray(2))[0]?.toString()).toBe("hello");
  });

  it("rejects oversized and negative payloads", () => {
    expect(() => new FrameAccumulator(2).push(Buffer.from([3, 0, 0, 0, 65, 66, 67]))).toThrow(PayloadLimitError);
    expect(() => new FrameAccumulator().push(Buffer.from([-1, 255, 255, 255]))).toThrow(PayloadLimitError);
  });

  it("rejects invalid payload limits", () => {
    expect(() => new FrameAccumulator(-1)).toThrow(RangeError);
    expect(() => new FrameAccumulator(1.5)).toThrow(RangeError);
  });

  it("accepts one-byte header fragments and truncated payload waits", () => {
    const accumulator = new FrameAccumulator();
    const frame = encodeFrame(Buffer.from("data"));
    for (const byte of frame.subarray(0, 4)) {
      expect(accumulator.push(Buffer.from([byte]))).toEqual([]);
    }
    expect(accumulator.push(frame.subarray(4, 5))).toEqual([]);
    expect(accumulator.pendingLength()).toBeGreaterThan(0);
  });

  it("supports empty payloads, reset, and exact frame boundaries", () => {
    const accumulator = new FrameAccumulator();
    expect(accumulator.push(encodeFrame(Buffer.alloc(0)))).toHaveLength(1);
    accumulator.reset();
    expect(accumulator.pendingLength()).toBe(0);
    expect(accumulator.push(encodeFrame(Buffer.from("x")))).toHaveLength(1);
    expect(accumulator.push(Buffer.concat([
      encodeFrame(Buffer.from("a")),
      encodeFrame(Buffer.from("b"))
    ])).map((frame) => frame.toString())).toEqual(["a", "b"]);
    expect(accumulator.pendingLength()).toBe(0);
  });
});
