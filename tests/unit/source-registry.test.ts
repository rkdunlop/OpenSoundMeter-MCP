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

  it("keeps the same source UUID independent across servers", () => {
    const registry = new SourceRegistry();
    registry.upsert({
      sourceUuid: "shared", serverUuid: "server-a", objectName: "Measurement", stored: false
    });
    registry.upsert({
      sourceUuid: "shared", serverUuid: "server-b", objectName: "Stored", stored: true
    });

    expect(registry.list("server-a")).toHaveLength(1);
    expect(registry.list("server-b")).toHaveLength(1);
    expect(registry.get("shared", "server-a")?.objectName).toBe("Measurement");
    expect(registry.get("shared", "server-b")?.objectName).toBe("Stored");
    expect(registry.get("shared")).toBeUndefined();

    registry.remove("shared", "server-a");
    expect(registry.get("shared", "server-a")).toBeUndefined();
    expect(registry.get("shared", "server-b")?.objectName).toBe("Stored");
    registry.remove("unknown", "server-a");
  });
});
