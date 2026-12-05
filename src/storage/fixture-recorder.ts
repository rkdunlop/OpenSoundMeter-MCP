import { createHash, randomUUID } from "node:crypto";
import { mkdir, open } from "node:fs/promises";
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
  private recordedBytes = 0;

  constructor(
    private readonly directory: string,
    private readonly storageQuotaBytes = RESOURCE_POLICY.fixtureStorageBytes
  ) {}

  async record(responseFrame: Buffer): Promise<FixtureRecord> {
    if (responseFrame.length + this.recordedBytes > this.storageQuotaBytes) {
      throw new Error(
        `Fixture storage quota exceeded: ${this.recordedBytes + responseFrame.length} > ${this.storageQuotaBytes}`
      );
    }
    await mkdir(this.directory, { recursive: true });
    const fixtureId = randomUUID();
    const target = path.resolve(this.directory, `${fixtureId}.qcompressed`);
    let handle;
    try {
      handle = await open(target, "wx");
      await handle.writeFile(responseFrame);
      await handle.sync();
    } finally {
      await handle?.close();
    }
    this.recordedBytes += responseFrame.length;
    return {
      fixtureId,
      sha256: createHash("sha256").update(responseFrame).digest("hex"),
      byteLength: responseFrame.length,
      validationStatus: "complete",
      recordedAt: new Date().toISOString(),
      path: target
    };
  }
}
