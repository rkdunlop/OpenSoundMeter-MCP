import { createHash, randomUUID } from "node:crypto";
import { mkdir, open, readdir, rename, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { RESOURCE_POLICY } from "../protocol/resource-policy.js";

export interface FixtureRecord {
  fixtureId: string;
  sha256: string;
  byteLength: number;
  validationStatus: "complete";
  recordedAt: string;
  path: string;
}

export class FixtureRecorder {
  private static readonly directoryStates = new Map<string, {
    initialized: boolean;
    recordedBytes: number;
    tail: Promise<void>;
  }>();

  constructor(
    private readonly directory: string,
    private readonly storageQuotaBytes = RESOURCE_POLICY.fixtureStorageBytes
  ) {}

  async record(responseFrame: Buffer): Promise<FixtureRecord> {
    if (!Buffer.isBuffer(responseFrame)) throw new Error("Fixture response frame must be a Buffer");
    if (responseFrame.length > this.storageQuotaBytes) {
      throw new Error(`Fixture response exceeds quota: ${responseFrame.length} > ${this.storageQuotaBytes}`);
    }
    const directory = path.resolve(this.directory);
    let state = FixtureRecorder.directoryStates.get(directory);
    if (!state) {
      state = { initialized: false, recordedBytes: 0, tail: Promise.resolve() };
      FixtureRecorder.directoryStates.set(directory, state);
    }
    let release!: () => void;
    const previous = state.tail;
    state.tail = new Promise<void>((resolve) => { release = resolve; });
    await previous;
    try {
      await mkdir(directory, { recursive: true });
      if (!state.initialized) {
        state.recordedBytes = 0;
        for (const name of await readdir(directory)) {
          if (!name.endsWith(".qcompressed")) continue;
          const info = await stat(path.resolve(directory, name));
          if (info.isFile()) state.recordedBytes += info.size;
        }
        state.initialized = true;
      }
      if (responseFrame.length + state.recordedBytes > this.storageQuotaBytes) {
        throw new Error(
          `Fixture storage quota exceeded: ${state.recordedBytes + responseFrame.length} > ${this.storageQuotaBytes}`
        );
      }
      const fixtureId = randomUUID();
      const target = path.resolve(directory, `${fixtureId}.qcompressed`);
      const temp = path.resolve(directory, `.${fixtureId}.tmp`);
      let handle;
      let writeError: unknown;
      try {
        handle = await open(temp, "wx");
        await handle.writeFile(responseFrame);
        await handle.sync();
      } catch (error) {
        writeError = error;
      } finally {
        await handle?.close();
      }
      if (writeError !== undefined) {
        await unlink(temp).catch(() => undefined);
        throw writeError;
      }
      try {
        await rename(temp, target);
      } catch (error) {
        await unlink(temp).catch(() => undefined);
        throw error;
      }
      state.recordedBytes += responseFrame.length;
      return {
        fixtureId,
        sha256: createHash("sha256").update(responseFrame).digest("hex"),
        byteLength: responseFrame.length,
        validationStatus: "complete",
        recordedAt: new Date().toISOString(),
        path: target
      };
    } finally {
      release();
    }
  }
}
