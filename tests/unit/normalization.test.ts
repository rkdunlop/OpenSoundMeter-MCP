import { describe, expect, it } from "vitest";
import {
  linearMagnitudeToDb, radiansToDegrees, normalizeFrequencyData, normalizeImpulseData
} from "../../src/measurement/normalization.js";

describe("measurement normalization", () => {
  it("converts linear magnitude and radians", () => {
    expect(linearMagnitudeToDb(1)).toBe(0);
    expect(linearMagnitudeToDb(0)).toBeNull();
    expect(radiansToDegrees(Math.PI)).toBeCloseTo(180);
  });

  it("preserves raw frequency data and marks malformed bins", () => {
    const result = normalizeFrequencyData([[100, 2, 1, Math.PI, 1], [50, 1, 0, 0, 2]]);
    expect(result[0]?.frequencyHz).toBe(100);
    expect(result[0]?.magnitudeDb).toBe(0);
    expect(result[1]?.validity).toBe("invalid");
    expect(result[1]?.warnings).toContain("Coherence outside 0 to 1");
    expect(result[1]?.warnings).toContain("Non-monotonic frequency array");
  });

  it("normalizes impulse rows without replacing values", () => {
    const result = normalizeImpulseData([[1.5, 0.25], [null, 2]]);
    expect(result[0]?.rawAmplitude).toBe(0.25);
    expect(result[1]?.validity).toBe("invalid");
  });

  it("handles missing arrays, malformed rows, and non-finite values", () => {
    expect(normalizeFrequencyData(undefined)).toEqual([]);
    expect(normalizeImpulseData(undefined)).toEqual([]);
    expect(normalizeFrequencyData([null, [NaN, Infinity, -1, null, null]])[0]?.validity).toBe("invalid");
    expect(normalizeImpulseData([null, [NaN, Infinity]])[1]?.validity).toBe("invalid");
  });

  it("rejects native Measurement row-count overflow", () => {
    expect(() => normalizeFrequencyData(Array(32_769).fill([100, 1, 1, 0, 1])))
      .toThrow("Frequency row count");
    expect(() => normalizeImpulseData(Array(65_537).fill([0, 1])))
      .toThrow("Impulse row count");
  });
});
