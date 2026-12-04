import { describe, expect, it } from "vitest";
import { parseLevelNotification } from "../../src/measurement/levels.js";

describe("structured level notifications", () => {
  it("parses A/B/C/Z and Fast/Slow while preserving raw data", () => {
    const data = { A: { Fast: -42.2, Slow: -41.1 }, Z: { Fast: -40 } };
    const result = parseLevelNotification({
      data, sourceUuid: "source", serverUuid: "server",
      localReceiptTimestamp: "2026-01-01T00:00:00Z"
    });
    expect(result.nativeData).toBe(data);
    expect(result.levels).toHaveLength(3);
    expect(result.calibrationStatus).toBe("unknown");
  });

  it("flags malformed, unexpected, invalid, and stale values", () => {
    const result = parseLevelNotification({
      data: { A: { Fast: "bad", Peak: 1 }, X: { Fast: -1 }, Z: null },
      localReceiptTimestamp: "2026-01-01T00:00:00Z",
      now: "2026-01-01T00:00:10Z",
      staleThresholdMs: 1000
    });
    expect(result.levels[0]?.numericValue).toBeNull();
    expect(result.unexpectedKeys).toContain("A.Peak");
    expect(result.unexpectedKeys).toContain("X");
    expect(result.warnings).toContain("Level notification is stale");
  });
});
