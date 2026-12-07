import { mkdir, open } from "node:fs/promises";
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
    this.assertSerializableSnapshot(snapshot);
    let serialized: string;
    try {
      serialized = JSON.stringify(snapshot, null, 2);
    } catch (error) {
      throw new Error(`Snapshot serialization failed: ${error instanceof Error ? error.message : "unknown"}`);
    }
    if (Buffer.byteLength(serialized, "utf8") > RESOURCE_POLICY.snapshotBytes) {
      throw new Error(`Serialized snapshot exceeds limit ${RESOURCE_POLICY.snapshotBytes}`);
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
    let handle;
    try {
      handle = await open(target, "r");
      const info = await handle.stat();
      if (info.size > RESOURCE_POLICY.snapshotBytes) {
        throw new Error(`Serialized snapshot exceeds limit ${RESOURCE_POLICY.snapshotBytes}`);
      }
      const buffer = Buffer.allocUnsafe(RESOURCE_POLICY.snapshotBytes + 1);
      let offset = 0;
      while (offset <= RESOURCE_POLICY.snapshotBytes) {
        const result = await handle.read(
          buffer,
          offset,
          RESOURCE_POLICY.snapshotBytes + 1 - offset,
          offset
        );
        if (result.bytesRead === 0) break;
        offset += result.bytesRead;
        if (offset > RESOURCE_POLICY.snapshotBytes) {
          throw new Error(`Serialized snapshot exceeds limit ${RESOURCE_POLICY.snapshotBytes}`);
        }
      }
      if (offset === 0) throw new Error("Serialized snapshot is empty");
      const text = buffer.subarray(0, offset).toString("utf8");
      const parsed = JSON.parse(text) as unknown;
      if (!parsed || typeof parsed !== "object") throw new Error("Serialized snapshot is not an object");
      return parsed as MeasurementSnapshot;
    } finally {
      await handle?.close();
    }
  }

  private assertSerializableSnapshot(snapshot: MeasurementSnapshot): void {
    if (!snapshot || typeof snapshot !== "object") throw new Error("Snapshot must be an object");
    if (!/^[A-Za-z0-9_-]+$/.test(snapshot.snapshotId)) throw new Error("Unsafe snapshot identifier");
    if (snapshot.snapshotSchemaVersion !== "1") throw new Error("Unsupported snapshot schema");
    let bytes = 0;
    const seen = new Set<object>();
    const visit = (value: unknown, depth: number): void => {
      if (depth > 64) throw new Error("Snapshot structure exceeds nesting limit");
      if (value === null || typeof value === "boolean" || typeof value === "number") {
        bytes += 8;
      } else if (typeof value === "string") {
        bytes += Buffer.byteLength(value, "utf8");
      } else if (Array.isArray(value)) {
        if (value.length > 65536) throw new Error("Snapshot array exceeds row limit");
        bytes += 2;
        for (const item of value) visit(item, depth + 1);
      } else if (typeof value === "object") {
        if (seen.has(value)) throw new Error("Snapshot contains circular reference");
        seen.add(value);
        const entries = Object.entries(value);
        if (entries.length > 4096) throw new Error("Snapshot object exceeds field limit");
        for (const [key, item] of entries) {
          bytes += Buffer.byteLength(key, "utf8") + 4;
          visit(item, depth + 1);
        }
      } else {
        throw new Error("Snapshot contains unsupported value");
      }
      if (bytes > RESOURCE_POLICY.snapshotBytes) {
        throw new Error(`Serialized snapshot exceeds limit ${RESOURCE_POLICY.snapshotBytes}`);
      }
    };
    visit(snapshot, 0);
  }
}
