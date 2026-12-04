import { describe, expect, it } from "vitest";
import dgram from "node:dgram";
import { UdpDiscovery } from "../../src/transport/udp-discovery.js";

describe("UDP discovery parsing", () => {
  it("accepts hello and source notifications and ignores malformed datagrams", () => {
    const discovery = new UdpDiscovery({ now: () => new Date("2026-01-01T00:00:00Z") });
    const received: unknown[] = [];
    discovery.onNotification((value) => received.push(value));
    const rinfo = { address: "127.0.0.1", family: "IPv4", port: 49007, size: 1 } as dgram.RemoteInfo;
    discovery.handleDatagram(Buffer.from('{"bad":'), rinfo);
    discovery.handleDatagram(Buffer.from(JSON.stringify({
      api: "Open Sound Meter", version: "1.5.2", host: "mock", message: "hello",
      uuid: "server", port: 49007, sources: [{ uuid: "source", objectName: "Measurement" }]
    })), rinfo);
    discovery.handleDatagram(Buffer.from(JSON.stringify({
      api: "Open Sound Meter", version: "1.5.2", message: "readyRead", source: "source"
    })), rinfo);
    expect(received).toHaveLength(2);
  });
});
