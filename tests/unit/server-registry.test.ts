import { describe, expect, it } from "vitest";
import { ServerRegistry } from "../../src/client/server-registry.js";

describe("server registry", () => {
  it("tracks multiple servers and duplicate hello messages", () => {
    const registry = new ServerRegistry();
    registry.upsert({
      serverUuid: "server-a", hostname: "a", ipAddress: "127.0.0.10", tcpPort: 49007,
      applicationVersion: "1.5.2", receiptTime: "2026-01-01T00:00:00Z",
      sources: [{ uuid: "source-a", objectName: "Measurement" }]
    });
    const duplicate = registry.upsert({
      serverUuid: "server-a", hostname: "a", ipAddress: "127.0.0.10", tcpPort: 49007,
      applicationVersion: "1.5.2", receiptTime: "2026-01-01T00:00:01Z"
    });
    expect(registry.list()).toHaveLength(1);
    expect(duplicate.lastSeen).toBe("2026-01-01T00:00:01Z");
  });

  it("retains the original endpoint after a conflicting advertisement", () => {
    const registry = new ServerRegistry();
    const original = registry.upsert({
      serverUuid: "server", hostname: "a", ipAddress: "127.0.0.10", tcpPort: 49007,
      applicationVersion: "1.5.2", receiptTime: "2026-01-01T00:00:00Z",
      sources: [{ uuid: "source-a", objectName: "Measurement" }]
    });
    const conflicting = registry.upsert({
      serverUuid: "server", hostname: "b", ipAddress: "127.0.0.11", tcpPort: 49008,
      applicationVersion: "1.5.2", receiptTime: "2026-01-01T00:00:01Z",
      sources: [{ uuid: "source-b", objectName: "Stored" }]
    });
    expect(original.ipAddress).toBe("127.0.0.10");
    expect(conflicting.ipAddress).toBe("127.0.0.10");
    expect(conflicting.tcpPort).toBe(49007);
    expect(conflicting.conflictWarnings.length).toBeGreaterThan(0);
    expect(conflicting.lastSeen).toBe("2026-01-01T00:00:00Z");
    expect(conflicting.hostname).toBe("a");
    expect([...conflicting.sources.keys()]).toEqual(["source-a"]);

    registry.markDisconnected("server");
    const recovered = registry.upsert({
      serverUuid: "server", hostname: "a", ipAddress: "127.0.0.10", tcpPort: 49007,
      applicationVersion: "1.5.2", receiptTime: "2026-01-01T00:00:02Z"
    });
    expect(recovered.connectionStatus).toBe("discovered");
    expect(recovered.lastSeen).toBe("2026-01-01T00:00:02Z");
  });

  it("expires stale servers and separates source UUIDs", () => {
    const registry = new ServerRegistry();
    registry.upsert({
      serverUuid: "server", hostname: "a", ipAddress: "127.0.0.10", tcpPort: 49007,
      applicationVersion: "1.5.2", receiptTime: "2026-01-01T00:00:00Z",
      sources: [{ uuid: "source", objectName: "Stored" }]
    });
    const expired = registry.expire("2026-01-01T00:01:00Z");
    expect(expired).toHaveLength(1);
    expect(expired[0]?.connectionStatus).toBe("disconnected");
    expect(registry.get("server")).toBe(expired[0]);
  });

  it("does not refresh diagnostics on a conflicting sender address", () => {
    const registry = new ServerRegistry();
    const server = registry.upsert({
      serverUuid: "server", hostname: "a", ipAddress: "127.0.0.10", tcpPort: 49007,
      applicationVersion: "1.5.2", receiptTime: "2026-01-01T00:00:00Z"
    });
    registry.upsert({
      serverUuid: "server", hostname: "a", ipAddress: "127.0.0.10", tcpPort: 49007,
      applicationVersion: "1.5.2", receiptTime: "2026-01-01T00:00:05Z",
      senderAddress: "127.0.0.99"
    });
    expect(server.lastSeen).toBe("2026-01-01T00:00:00Z");
    expect(server.conflictWarnings).toContain("Hello sender address differs from advertised endpoint");
  });
});
