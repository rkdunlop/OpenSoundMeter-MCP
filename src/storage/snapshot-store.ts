import { mkdir, open, readFile, stat } from "node:fs/promises";
import path from "node:path";
import type { MeasurementSnapshot } from "../measurement/snapshot.js";
import { RESOURCE_POLICY } from "../protocol/resource-policy.js";

export class SnapshotStore {
  constructor(private readonly directory: string) {}

  private safePath(snapshotId: string): string {
    if (!/^[A-Za-z0-9_-]+$/.test(snapshotId)) throw new Error("Unsafe snapshot identifier");
    const resolved = path.resolve(this.directory);
    const target = path.resolve(resolved, `${snapshotId}.json`);
    if (path.dirname(target) !== resolved) throw new Error("Snapshot path traversal detected");
    return target;
  }

  async save(snapshot: MeasurementSnapshot): Promise<string> {
    const serialized = JSON.stringify(snapshot, null, 2);
    if (Buffer.byteLength(serialized, "utf8") > RESOURCE_POLICY.snapshotBytes) {
      throw new Error(
        `Serialized snapshot exceeds limit ${RESOURCE_POLICY.snapshotBytes}`
      );
    }
    await mkdir(this.directory, { recursive: true });
    const target = this.safePath(snapshot.snapshotId);
    let handle;
    try {
      handle = await open(target, "wx");
      await handle.writeFile(serialized, "utf8");
      await handle.sync();
      return target;
    } finally {
      await handle?.close();
    }
  }

  async load(snapshotId: string): Promise<MeasurementSnapshot> {
    const target = this.safePath(snapshotId);
    const info = await stat(target);
    if (info.size > RESOURCE_POLICY.snapshotBytes) {
      throw new Error(`Serialized snapshot exceeds limit ${RESOURCE_POLICY.snapshotBytes}`);
    }
    const text = await readFile(target, "utf8");
    return JSON.parse(text) as MeasurementSnapshot;
  }
}
