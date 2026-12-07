import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FixtureRecorder } from "../../src/storage/fixture-recorder.js";

describe("fixture recorder", () => {
  it("publishes only complete fixtures and enforces aggregate quota", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "osm-fixtures-"));
    try {
      const recorder = new FixtureRecorder(directory, 16);
      await expect(recorder.record(Buffer.alloc(16, 1))).resolves.toMatchObject({
        byteLength: 16,
        validationStatus: "complete"
      });
      await expect(recorder.record(Buffer.alloc(1, 2))).rejects.toThrow("Fixture storage quota exceeded");
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("shares reservations across recorder instances and accounts for existing files", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "osm-fixtures-multi-"));
    try {
      const first = new FixtureRecorder(directory, 16);
      const second = new FixtureRecorder(directory, 16);
      await Promise.all([
        first.record(Buffer.alloc(8, 1)),
        second.record(Buffer.alloc(8, 2))
      ]);
      await expect(first.record(Buffer.alloc(1, 3))).rejects.toThrow("Fixture storage quota exceeded");

      const restart = new FixtureRecorder(directory, 16);
      await expect(restart.record(Buffer.alloc(1, 4))).rejects.toThrow("Fixture storage quota exceeded");
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
