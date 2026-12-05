import { describe, expect, it, vi } from "vitest";
import { OsmClient } from "../../src/client/osm-client.js";
import { TcpClient } from "../../src/transport/tcp-client.js";

describe("public OSM client", () => {
  it("does not start UDP discovery in TCP-only mode", async () => {
    const start = vi.fn();
    const stop = vi.fn();
    const discovery = {
      onNotification: vi.fn(() => vi.fn()),
      start,
      stop
    };
    const client = new OsmClient({ tcpOnly: true, discovery });
    await client.stopDiscovery();
    expect(start).not.toHaveBeenCalled();
    expect(stop).toHaveBeenCalledTimes(1);
  });
  it("requires live mode and an approved endpoint", async () => {
    const client = new OsmClient();
    client.servers.upsert({
      serverUuid: "server", hostname: "mock", ipAddress: "127.0.0.1", tcpPort: 49007,
      applicationVersion: "1.5.2", receiptTime: "2026-01-01T00:00:00Z"
    });
    client.sources.upsert({
      sourceUuid: "source", serverUuid: "server", objectName: "Measurement", stored: false
    });
    await expect(client.getSourceSettings("server", "source")).rejects.toThrow("Live mode");
  });

  it("retrieves settings and data through an injected read-only transport", async () => {
    const request = vi.fn()
      .mockResolvedValueOnce({
        api: "Open Sound Meter", version: "1.5.2", message: "sourceSettings",
        uuid: "source", name: "Mock", active: true, sampleRate: 48000, mode: 12
      })
      .mockResolvedValueOnce({
        api: "Open Sound Meter", version: "1.5.2", message: "sourceData",
        uuid: "source", ftdata: [[100, 1, 1, 0, 1]], timeData: [[0, 1]]
      })
      .mockResolvedValueOnce({
        api: "Open Sound Meter", version: "1.5.2", message: "sourceSettings",
        uuid: "source", name: "Mock", active: true, sampleRate: 48000, mode: 12
      })
      .mockResolvedValueOnce({
        api: "Open Sound Meter", version: "1.5.2", message: "sourceData",
        uuid: "source", ftdata: [[100, 1, 1, 0, 1]], timeData: [[0, 1]]
      })
      .mockResolvedValueOnce({
        api: "Open Sound Meter", version: "1.5.2", message: "sourceSettings",
        uuid: "source", name: "Mock", active: true, sampleRate: 48000, mode: 12
      });
    const tcpClient = { request } as unknown as TcpClient;
    const client = new OsmClient({
      liveMode: true,
      approvedEndpoints: [{ ip: "127.0.0.1", tcpPort: 49007 }],
      tcpClient,
      now: () => new Date("2026-01-01T00:00:01Z")
    });
    client.servers.upsert({
      serverUuid: "server", hostname: "mock", ipAddress: "127.0.0.1", tcpPort: 49007,
      applicationVersion: "1.5.2", receiptTime: "2026-01-01T00:00:00Z"
    });
    client.sources.upsert({
      sourceUuid: "source", serverUuid: "server", objectName: "Measurement", stored: false
    });
    expect(await client.getSourceSettings("server", "source")).toMatchObject({ message: "sourceSettings" });
    expect(await client.getMeasurement("server", "source")).toMatchObject({ rawResponse: { message: "sourceData" } });
    const snapshot = await client.createSnapshot("server", "source");
    expect(snapshot.snapshot.snapshotConsistencyStatus).toBe("no_relevant_settings_change_detected");
  });
});
