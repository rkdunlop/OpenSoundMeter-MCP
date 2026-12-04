import { describe, expect, it, vi } from "vitest";
import dgram from "node:dgram";
import { OsmClient } from "../../src/client/osm-client.js";
import { TcpClient } from "../../src/transport/tcp-client.js";
import { UdpDiscovery, type OsmNotification } from "../../src/transport/udp-discovery.js";
import { helloSchema } from "../../src/protocol/schemas.js";

const serverA = "server-a";
const serverB = "server-b";
const sourceA = "source-a";
const endpointA = { ip: "127.0.0.1", tcpPort: 49007 };

function remoteInfo(address: string): dgram.RemoteInfo {
  return { address, family: "IPv4", port: 49007, size: 1 } as dgram.RemoteInfo;
}

function helloEvent(
  address: string,
  serverUuid: string,
  receiptTime: string,
  sources: Array<{ uuid: string; objectName: string }>
): OsmNotification {
  return {
    kind: "hello",
    value: helloSchema.parse({
      api: "Open Sound Meter", version: "1.5.2", host: serverUuid,
      message: "hello", uuid: serverUuid, time: receiptTime, port: 49007,
      sources, generator: "disable"
    }),
    rinfo: remoteInfo(address),
    receiptTime
  };
}

class FakeDiscovery {
  private readonly handlers = new Set<(message: OsmNotification) => void>();
  readonly start = vi.fn(async () => undefined);
  readonly stop = vi.fn(async () => undefined);

  onNotification(handler: (message: OsmNotification) => void): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  emit(message: OsmNotification): void {
    for (const handler of this.handlers) handler(message);
  }

  listenerCount(): number {
    return this.handlers.size;
  }
}

function createFixture(approvedEndpoints = [endpointA]) {
  let now = new Date("2026-12-03T22:00:00.000Z");
  let onMeasurement: (() => void) | undefined;
  let settingsRequests = 0;
  let failFinalSettings = false;
  const discovery = new UdpDiscovery({ now: () => new Date(now) });
  const request = vi.fn(async (
    _ip: string,
    _tcpPort: number,
    message: "requestChanged" | "requestData",
    payload: object
  ) => {
    const uuid = String((payload as { uuid?: string }).uuid ?? sourceA);
    if (message === "requestChanged") {
      settingsRequests++;
      if (failFinalSettings && settingsRequests === 2) throw new Error("final settings unavailable");
      return {
        api: "Open Sound Meter", version: "1.5.2", message: "sourceSettings",
        uuid, name: "Fixture", active: true, sampleRate: 48000, mode: 12, gain: 0
      };
    }
    onMeasurement?.();
    return {
      api: "Open Sound Meter", version: "1.5.2", message: "sourceData",
      uuid, ftdata: [[100, 1, 1, 0, 1]], timeData: [[0, 1]]
    };
  });
  const client = new OsmClient({
    liveMode: true,
    approvedEndpoints,
    discovery,
    tcpClient: { request } as unknown as TcpClient,
    now: () => new Date(now)
  });

  const sendHello = (
    address: string,
    serverUuid: string,
    sources: Array<{ uuid: string; objectName: string }> = [],
    receiptTime = now.toISOString()
  ) => {
    discovery.handleDatagram(Buffer.from(JSON.stringify({
      api: "Open Sound Meter", version: "1.5.2", host: serverUuid,
      message: "hello", uuid: serverUuid, time: receiptTime, port: 49007,
      sources, generator: "disable"
    })), remoteInfo(address));
  };
  const sendNotification = (
    address: string,
    serverUuid: string,
    sourceUuid: string,
    message: "added" | "removed" | "changed" | "readyRead",
    objectName = "Measurement",
    receiptTime = now.toISOString()
  ) => {
    discovery.handleDatagram(Buffer.from(JSON.stringify({
      api: "Open Sound Meter", version: "1.5.2", host: serverUuid,
      message, uuid: serverUuid, source: sourceUuid, objectName,
      data: { group: "group-a" }, time: receiptTime
    })), remoteInfo(address));
  };

  return {
    client,
    discovery,
    request,
    sendHello,
    sendNotification,
    setNow(value: string) { now = new Date(value); },
    setOnMeasurement(handler?: () => void) { onMeasurement = handler; },
    failFinalSettings() { failFinalSettings = true; }
  };
}

describe("public client discovery recovery", () => {
  it("adds provisional sources, deduplicates, removes, re-adds, and reconciles hello inventory", () => {
    const fixture = createFixture();
    fixture.sendHello(endpointA.ip, serverA, [{ uuid: sourceA, objectName: "Measurement" }]);
    fixture.sendNotification(endpointA.ip, serverA, "source-new", "added");

    expect(fixture.client.listSources(serverA)).toHaveLength(2);
    expect(fixture.client.sources.get("source-new", serverA)).toMatchObject({
      objectName: "Measurement", metadataStatus: "provisional", groupUuid: "group-a"
    });

    fixture.sendNotification(endpointA.ip, serverA, "source-new", "added");
    expect(fixture.client.listSources(serverA)).toHaveLength(2);

    fixture.sendNotification(endpointA.ip, serverA, sourceA, "removed");
    fixture.sendNotification(endpointA.ip, serverA, "unknown-source", "removed");
    expect(fixture.client.listSources(serverA).map((source) => source.sourceUuid)).toEqual(["source-new"]);

    fixture.sendNotification(endpointA.ip, serverA, sourceA, "added");
    expect(fixture.client.sources.get(sourceA, serverA)?.metadataStatus).toBe("provisional");
    fixture.sendHello(endpointA.ip, serverA, [{ uuid: sourceA, objectName: "Measurement" }]);
    expect(fixture.client.listSources(serverA).map((source) => source.sourceUuid)).toEqual([sourceA]);
    expect(fixture.client.sources.get(sourceA, serverA)?.metadataStatus).toBe("complete");
  });

  it("keeps server inventories separate and ignores conflicting-origin notifications", async () => {
    const fixture = createFixture([endpointA]);
    fixture.sendHello(endpointA.ip, serverA, [{ uuid: "shared", objectName: "Measurement" }]);
    fixture.sendHello("127.0.0.2", serverB, [{ uuid: "shared", objectName: "Stored" }]);

    expect(fixture.client.sources.get("shared", serverA)?.objectName).toBe("Measurement");
    expect(fixture.client.sources.get("shared", serverB)?.objectName).toBe("Stored");

    fixture.sendNotification("127.0.0.99", serverA, "spoofed-source", "added");
    expect(fixture.client.sources.get("spoofed-source", serverA)).toBeUndefined();

    fixture.sendNotification("127.0.0.2", serverB, "unapproved-source", "added");
    expect(fixture.client.sources.get("unapproved-source", serverB)?.metadataStatus).toBe("provisional");
    await expect(fixture.client.getSourceSettings(serverB, "unapproved-source")).rejects.toThrow("not approved");
    expect(fixture.request).not.toHaveBeenCalled();

    fixture.sendHello("127.0.0.9", serverB, [{ uuid: "redirected", objectName: "Measurement" }]);
    fixture.sendNotification("127.0.0.9", serverB, "redirected", "added");
    expect(fixture.client.servers.get(serverB)).toMatchObject({
      ipAddress: "127.0.0.2", tcpPort: 49007
    });
    expect(fixture.client.sources.get("redirected", serverB)).toBeUndefined();
    expect(fixture.request).not.toHaveBeenCalled();
  });

  it("expires servers automatically, retains history, hides their sources, and recovers on hello", async () => {
    vi.useFakeTimers();
    const discovery = new FakeDiscovery();
    let now = new Date("2026-12-03T22:00:00.000Z");
    const client = new OsmClient({
      discovery,
      serverExpirationMs: 3_000,
      now: () => new Date(now)
    });

    try {
      await client.discover();
      discovery.emit(helloEvent("127.0.0.1", serverA, now.toISOString(), [{ uuid: sourceA, objectName: "Measurement" }]));
      now = new Date("2026-12-03T22:00:02.000Z");
      discovery.emit(helloEvent("127.0.0.2", serverB, now.toISOString(), [{ uuid: "source-b", objectName: "Measurement" }]));

      now = new Date("2026-12-03T22:00:04.000Z");
      await vi.advanceTimersByTimeAsync(1_000);
      expect(client.servers.get(serverA)?.connectionStatus).toBe("disconnected");
      expect(client.servers.get(serverB)?.connectionStatus).toBe("discovered");
      expect(client.servers.get(serverA)).toBeDefined();
      expect(client.listSources(serverA)).toEqual([]);
      expect(client.listSources(serverB)).toHaveLength(1);

      now = new Date("2026-12-03T22:00:06.000Z");
      await vi.advanceTimersByTimeAsync(1_000);
      expect(client.servers.get(serverB)?.connectionStatus).toBe("disconnected");
      expect(client.listSources()).toEqual([]);

      discovery.emit(helloEvent("127.0.0.1", serverA, now.toISOString(), [{ uuid: sourceA, objectName: "Measurement" }]));
      expect(client.servers.get(serverA)?.connectionStatus).toBe("discovered");
      expect(client.listSources(serverA)).toHaveLength(1);

      await client.stopDiscovery();
      expect(discovery.listenerCount()).toBe(0);
      expect(vi.getTimerCount()).toBe(0);
      const lastSeen = client.servers.get(serverA)?.lastSeen;
      discovery.emit(helloEvent("127.0.0.1", serverA, "2026-12-03T22:00:20.000Z", []));
      expect(client.servers.get(serverA)?.lastSeen).toBe(lastSeen);

      await client.discover();
      discovery.emit(helloEvent("127.0.0.1", serverA, "2026-12-03T22:00:21.000Z", [{ uuid: sourceA, objectName: "Measurement" }]));
      expect(client.servers.get(serverA)?.lastSeen).toBe("2026-12-03T22:00:21.000Z");
      await client.stopDiscovery();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      await client.stopDiscovery();
      vi.useRealTimers();
    }
  });
});

describe("notification-to-snapshot integration", () => {
  it("marks a snapshot potentially inconsistent for a relevant change during acquisition", async () => {
    const fixture = createFixture();
    fixture.sendHello(endpointA.ip, serverA, [{ uuid: sourceA, objectName: "Measurement" }]);
    fixture.setOnMeasurement(() => fixture.sendNotification(endpointA.ip, serverA, sourceA, "changed"));

    const { snapshot } = await fixture.client.createSnapshot(serverA, sourceA);
    expect(snapshot.snapshotConsistencyStatus).toBe("potentially_inconsistent");
    expect(snapshot.acquisition.observedSourceChanges).toHaveLength(1);
    expect(snapshot.captureTime).toBeNull();
    expect(snapshot.captureTimeKnown).toBe(false);
  });

  it("ignores notifications outside acquisition and for unrelated sources or servers", async () => {
    const fixture = createFixture();
    fixture.sendHello(endpointA.ip, serverA, [
      { uuid: sourceA, objectName: "Measurement" },
      { uuid: "other-source", objectName: "Measurement" }
    ]);
    fixture.sendHello("127.0.0.2", serverB, [{ uuid: "other-server-source", objectName: "Measurement" }]);
    fixture.sendNotification(endpointA.ip, serverA, sourceA, "changed");
    fixture.setOnMeasurement(() => {
      fixture.sendNotification(endpointA.ip, serverA, "other-source", "changed");
      fixture.sendNotification("127.0.0.2", serverB, "other-server-source", "changed");
    });

    const { snapshot } = await fixture.client.createSnapshot(serverA, sourceA);
    fixture.sendNotification(endpointA.ip, serverA, sourceA, "changed");
    expect(snapshot.snapshotConsistencyStatus).toBe("no_relevant_settings_change_detected");
    expect(snapshot.acquisition.observedSourceChanges).toEqual([]);
    expect(snapshot.captureTime).toBeNull();
    expect(snapshot.captureTimeKnown).toBe(false);
  });

  it("classifies removal, server disconnection, and failed final settings as incomplete", async () => {
    const removed = createFixture();
    removed.sendHello(endpointA.ip, serverA, [{ uuid: sourceA, objectName: "Measurement" }]);
    removed.setOnMeasurement(() => removed.sendNotification(endpointA.ip, serverA, sourceA, "removed"));
    const removedSnapshot = await removed.client.createSnapshot(serverA, sourceA);
    expect(removedSnapshot.snapshot.snapshotConsistencyStatus).toBe("incomplete");
    expect(removedSnapshot.snapshot.validationWarnings).toContain("Source was removed during acquisition");

    const disconnected = createFixture();
    disconnected.sendHello(endpointA.ip, serverA, [{ uuid: sourceA, objectName: "Measurement" }]);
    disconnected.setOnMeasurement(() => disconnected.client.servers.markDisconnected(serverA));
    const disconnectedSnapshot = await disconnected.client.createSnapshot(serverA, sourceA);
    expect(disconnectedSnapshot.snapshot.snapshotConsistencyStatus).toBe("incomplete");
    expect(disconnectedSnapshot.snapshot.freshnessClassification).toBe("disconnected");

    const failedFinalSettings = createFixture();
    failedFinalSettings.sendHello(endpointA.ip, serverA, [{ uuid: sourceA, objectName: "Measurement" }]);
    failedFinalSettings.failFinalSettings();
    const failedSnapshot = await failedFinalSettings.client.createSnapshot(serverA, sourceA);
    expect(failedSnapshot.snapshot.snapshotConsistencyStatus).toBe("incomplete");
    expect(failedSnapshot.snapshot.validationWarnings.some((warning) =>
      warning.includes("Final settings retrieval failed"))).toBe(true);
  });
});
