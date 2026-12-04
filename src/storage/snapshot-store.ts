import { mkdir, open, readFile } from "node:fs/promises";
import path from "node:path";
import type { MeasurementSnapshot } from "../measurement/snapshot.js";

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
    await mkdir(this.directory, { recursive: true });
    const target = this.safePath(snapshot.snapshotId);
    let handle;
    try {
      handle = await open(target, "wx");
      await handle.writeFile(JSON.stringify(snapshot, null, 2), "utf8");
      await handle.sync();
      return target;
    } finally {
      await handle?.close();
    }
  }

  async load(snapshotId: string): Promise<MeasurementSnapshot> {
    const text = await readFile(this.safePath(snapshotId), "utf8");
    return JSON.parse(text) as MeasurementSnapshot;
  }
}
