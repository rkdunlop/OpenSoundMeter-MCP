import { describe, expect, it } from "vitest";
import { compareSnapshotSettings, canonicalSettings } from "../../src/measurement/consistency.js";

describe("snapshot consistency", () => {
  it("detects unchanged and changed relevant settings", () => {
    const initial = { active: true, sampleRate: 48000, mode: 12, gain: 0 };
    expect(compareSnapshotSettings({ initialSettings: initial, finalSettings: { ...initial } }).status)
      .toBe("no_relevant_settings_change_detected");
    expect(compareSnapshotSettings({ initialSettings: initial, finalSettings: { ...initial, gain: 3 } }).status)
      .toBe("potentially_inconsistent");
  });

  it("reports missing, incomplete, and source-removal states", () => {
    expect(compareSnapshotSettings({ initialSettings: null, finalSettings: null }).status).toBe("incomplete");
    expect(compareSnapshotSettings({ initialSettings: {}, finalSettings: null }).status).toBe("unknown");
    expect(compareSnapshotSettings({
      initialSettings: {}, finalSettings: {}, sourceRemoved: true
    }).status).toBe("potentially_inconsistent");
  });

  it("ignores irrelevant fields in canonical settings", () => {
    expect(canonicalSettings({ active: true, unrelated: 1 })).toBe(canonicalSettings({ active: true, unrelated: 2 }));
  });

  it("records final-request errors and source-change notifications", () => {
    const errorResult = compareSnapshotSettings({
      initialSettings: {}, finalSettings: null, finalSettingsError: new Error("timeout")
    });
    expect(errorResult.status).toBe("incomplete");
    expect(errorResult.settingsComparison).toBe("error");
    expect(errorResult.warnings[0]).toContain("Final settings retrieval failed");

    const changeResult = compareSnapshotSettings({
      initialSettings: {}, finalSettings: {}, sourceChangeTimes: ["2026-01-01T00:00:01Z"]
    });
    expect(changeResult.status).toBe("potentially_inconsistent");
  });

  it("classifies server disconnection and failed final settings as incomplete", () => {
    const disconnected = compareSnapshotSettings({
      initialSettings: {},
      finalSettings: null,
      serverDisconnected: true
    });
    expect(disconnected.status).toBe("incomplete");
    expect(disconnected.warnings).toContain("Server disconnected during acquisition");

    const failedFinalSettings = compareSnapshotSettings({
      initialSettings: {},
      finalSettings: null,
      finalSettingsError: new Error("endpoint is no longer available")
    });
    expect(failedFinalSettings.status).toBe("incomplete");
    expect(failedFinalSettings.settingsComparison).toBe("error");
  });
});
