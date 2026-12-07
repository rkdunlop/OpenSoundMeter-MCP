import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SnapshotStore } from "../../src/storage/snapshot-store.js";
import type { MeasurementSnapshot } from "../../src/measurement/snapshot.js";

describe("snapshot storage", () => {
  const makeSnapshot = (snapshotId = "abc-123"): MeasurementSnapshot => ({
    snapshotSchemaVersion: "1",
    snapshotId,
    serverIdentity: { uuid: "server", hostname: "host", ipAddress: "127.0.0.1", tcpPort: 49007, applicationVersion: "1.5.2" },
    sourceIdentity: { uuid: "source", objectName: "Measurement" },
    rawSourceSettings: {}, normalizedSourceSettings: {},
    rawFrequencyDomain: [], normalizedFrequencyDomain: [],
    rawTimeDomain: [], normalizedTimeDomain: [], levels: null,
    acquisition: { serverHelloTime: null, settingsRequestStart: null, settingsResponseReceipt: null,
      measurementRequestStart: null, measurementResponseReceipt: null, snapshotCompletion: new Date().toISOString(),
      retrievalTimeSpanMs: null, initialSettingsTimestamp: null, finalSettingsTimestamp: null,
      totalAcquisitionDurationMs: null, settingsComparisonResult: "missing", observedSourceChanges: [] },
    freshnessClassification: "unknown", captureTime: null, captureTimeKnown: false,
    calibrationStatus: "unknown", validationWarnings: [], snapshotConsistencyStatus: "unknown",
    clientSoftwareVersion: "0.2.0"
  });

  it("prevents path traversal and overwrite", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "osm-snapshot-"));
    try {
      const store = new SnapshotStore(directory);
      const snapshot = {
        snapshotSchemaVersion: "1",
        snapshotId: "abc-123",
        serverIdentity: { uuid: "server", hostname: "host", ipAddress: "127.0.0.1", tcpPort: 49007, applicationVersion: "1.5.2" },
        sourceIdentity: { uuid: "source", objectName: "Measurement" },
        rawSourceSettings: {}, normalizedSourceSettings: {},
        rawFrequencyDomain: [], normalizedFrequencyDomain: [],
        rawTimeDomain: [], normalizedTimeDomain: [], levels: null,
        acquisition: { serverHelloTime: null, settingsRequestStart: null, settingsResponseReceipt: null,
          measurementRequestStart: null, measurementResponseReceipt: null, snapshotCompletion: new Date().toISOString(),
          retrievalTimeSpanMs: null,
          initialSettingsTimestamp: null, finalSettingsTimestamp: null,
          totalAcquisitionDurationMs: null, settingsComparisonResult: "missing",
          observedSourceChanges: [] },
        freshnessClassification: "unknown", captureTime: null, captureTimeKnown: false,
        calibrationStatus: "unknown", validationWarnings: [], snapshotConsistencyStatus: "unknown",
        clientSoftwareVersion: "0.2.0"
      } satisfies MeasurementSnapshot;
      await store.save(snapshot);
      await expect(store.save(snapshot)).rejects.toThrow();
      await expect(store.save({ ...snapshot, snapshotId: "../escape" })).rejects.toThrow();
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("rejects oversized serialization before JSON allocation and rejects oversized loads", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "osm-snapshot-limit-"));
    try {
      const store = new SnapshotStore(directory);
      const snapshot = makeSnapshot("oversized");
      await expect(store.save({
        ...snapshot,
        rawSourceSettings: { blob: "A".repeat(16 * 1024 * 1024) }
      })).rejects.toThrow("Serialized snapshot exceeds limit");
      await writeFile(path.join(directory, "oversized.json"), Buffer.alloc(16 * 1024 * 1024 + 1, 65));
      await expect(store.load("oversized")).rejects.toThrow("Serialized snapshot exceeds limit");
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("rejects circular snapshot structures and unsafe identifiers", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "osm-snapshot-invalid-"));
    try {
      const store = new SnapshotStore(directory);
      const snapshot = makeSnapshot("valid");
      const circular = snapshot as MeasurementSnapshot & { circular?: unknown };
      circular.circular = circular;
      await expect(store.save(circular)).rejects.toThrow("circular");
      await expect(store.save(makeSnapshot("../escape"))).rejects.toThrow("Unsafe");
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
