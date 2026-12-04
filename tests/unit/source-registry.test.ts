import { describe, expect, it } from "vitest";
import { SourceRegistry } from "../../src/client/source-registry.js";

describe("source registry", () => {
  it("supports add, remove, and server-scoped enumeration", () => {
    const registry = new SourceRegistry();
    registry.upsert({ sourceUuid: "a", serverUuid: "server", objectName: "Measurement", stored: false });
    registry.upsert({ sourceUuid: "b", serverUuid: "server", objectName: "Stored", stored: true });
    expect(registry.list("server")).toHaveLength(2);
    registry.remove("a");
    expect(registry.get("a")).toBeUndefined();
  });
});
