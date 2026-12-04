import { describe, expect, it } from "vitest";
import { classifyFreshness } from "../../src/measurement/freshness.js";

describe("measurement freshness", () => {
  it("never converts network receipt time into capture time", () => {
    const result = classifyFreshness({
      now: "2026-01-01T00:00:05Z",
      serverLastSeen: "2026-01-01T00:00:04Z",
      captureTimeUnknown: true
    });
    expect(result.captureTime).toBeNull();
    expect(result.captureTimeKnown).toBe(false);
  });

  it("classifies disconnected, inactive, and stored sources conservatively", () => {
    expect(classifyFreshness({ captureTimeUnknown: true, disconnected: true }).classification).toBe("disconnected");
    expect(classifyFreshness({ captureTimeUnknown: true, active: false }).classification).toBe("invalid");
    expect(classifyFreshness({ captureTimeUnknown: true, stored: true }).classification).toBe("stored_measurement");
  });

  it("distinguishes recent and stale network activity", () => {
    const recent = classifyFreshness({
      now: "2026-01-01T00:00:02Z",
      serverLastSeen: "2026-01-01T00:00:01Z",
      captureTimeUnknown: true,
      staleThresholdMs: 5000
    });

    expect(recent.classification).toBe("recent_activity");
    const stale = classifyFreshness({
      now: "2026-01-01T00:00:10Z",
      sourceLastNotification: "2026-01-01T00:00:01Z",
      captureTimeUnknown: true,
      staleThresholdMs: 5000
    });
    expect(stale.classification).toBe("stale");
  });

  it("reports unknown and settings-change warnings", () => {
    const unknown = classifyFreshness({ captureTimeUnknown: true });
    expect(unknown.classification).toBe("unknown");
    const changed = classifyFreshness({
      captureTimeUnknown: true, active: true, settingsChangedDuringSnapshot: true,
      serverLastSeen: "2026-01-01T00:00:01Z", now: "2026-01-01T00:00:02Z"
    });
    expect(changed.warnings).toContain("Source settings changed during snapshot acquisition");
  });
});
