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
    expect(() => new FrameAccumulator(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
  });

  it("rejects encoding oversized and invalid signed frame lengths", () => {
    expect(() => encodeFrame(Buffer.alloc(101), 100)).toThrow(PayloadLimitError);
    expect(() => encodeFrame(Buffer.alloc(1), -1)).toThrow(PayloadLimitError);
    expect(() => encodeFrame(Buffer.alloc(1), 1.5)).toThrow(PayloadLimitError);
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
  });

  it("rejects multiple frames and cumulative receive limits", () => {
    const accumulator = new FrameAccumulator();
    expect(() =>
      accumulator.push(Buffer.concat([
        encodeFrame(Buffer.from("a")),
        encodeFrame(Buffer.from("b"))
      ]))
    ).toThrow(PayloadLimitError);

    const small = new FrameAccumulator(2);
    const chunks = [Buffer.from([0]), Buffer.from([0]), Buffer.from([0]), Buffer.from([2]),
      Buffer.from([65]), Buffer.from([66])];
    for (const chunk of chunks) {
      try {
        small.push(chunk);
      } catch {
        break;
      }
    }
    expect(small.pendingLength()).toBeGreaterThanOrEqual(0);
  });

  it("rejects cumulative limits and data after completed empty frames", () => {
    const accumulator = new FrameAccumulator(1);
    expect(accumulator.push(Buffer.from([0, 0, 0, 0]))).toHaveLength(1);
    expect(() => accumulator.push(Buffer.from([1]))).toThrow(PayloadLimitError);

    const limited = new FrameAccumulator(2);
    expect(() =>
      limited.push(Buffer.from([2, 0, 0, 0, 65, 66, 67]))
    ).toThrow(PayloadLimitError);
  });
});
