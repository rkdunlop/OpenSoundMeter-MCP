import { EventEmitter } from "node:events";
import type { Socket } from "node:net";
import dgram from "node:dgram";
import { describe, expect, it, vi } from "vitest";
import { TcpClient, EndpointNotApprovedError } from "../../src/transport/tcp-client.js";
import { OsmClient } from "../../src/client/osm-client.js";
import { UdpDiscovery } from "../../src/transport/udp-discovery.js";
import { ReadOnlyViolationError } from "../../src/protocol/messages.js";
import { encodeFrame } from "../../src/protocol/framing.js";
import { qtCompress } from "../../src/protocol/compression.js";

class FakeSocket extends EventEmitter {
  setTimeout = vi.fn();
  destroy = vi.fn();
  write = vi.fn();
  end = vi.fn();
}

function validResponseFrame(uuid = "requested"): Buffer {
  const response = Buffer.from(JSON.stringify({
    api: "Open Sound Meter", version: "1.5.2", message: "sourceData", uuid
  }));
  return encodeFrame(qtCompress(response));
}

describe("TCP safety", () => {
  it("rejects concurrent in-flight requests and releases the slot after cleanup", async () => {
    const socket = new FakeSocket();
    const client = new TcpClient({
      approvedEndpoints: [{ ip: "127.0.0.1", tcpPort: 49007 }],
      socketFactory: () => socket as unknown as Socket
    });
    const first = client.request("127.0.0.1", 49007, "requestData", { uuid: "first" });
    await expect(client.request("127.0.0.1", 49007, "requestData", { uuid: "second" }))
      .rejects.toThrow("Concurrent TCP request limit exceeded");
    socket.emit("connect");
    socket.emit("data", validResponseFrame("first"));
    socket.emit("end");
    await expect(first).resolves.toMatchObject({ uuid: "first" });
  });

  it("never creates a socket for a prohibited or unapproved request", async () => {
    const factory = vi.fn();
    const client = new TcpClient({ approvedEndpoints: [{ ip: "127.0.0.1", tcpPort: 49007 }], socketFactory: factory });
    await expect(client.request("127.0.0.1", 49007, "update" as "requestData", {})).rejects.toBeInstanceOf(ReadOnlyViolationError);
    await expect(client.request("127.0.0.2", 49007, "requestData", {})).rejects.toBeInstanceOf(EndpointNotApprovedError);
    expect(factory).not.toHaveBeenCalled();
  });

  const endpointCases: Array<[string, string, number, boolean]> = [
    ["approved IP and port", "127.0.0.1", 49007, true],
    ["approved IP and unapproved port", "127.0.0.1", 49008, false],
    ["unapproved IP and approved port", "127.0.0.2", 49007, false],
    ["unapproved IP and port", "127.0.0.2", 49008, false]
  ];

  it.each(endpointCases)("enforces the exact allowlisted endpoint: %s", async (_label, ip, port, approved) => {
    const socket = new FakeSocket();
    const factory = vi.fn(() => socket as unknown as Socket);
    const client = new TcpClient({
      approvedEndpoints: [{ ip: "127.0.0.1", tcpPort: 49007 }],
      socketFactory: factory
    });

    if (!approved) {
      await expect(client.request(ip, port, "requestData", { uuid: "requested" }))
        .rejects.toBeInstanceOf(EndpointNotApprovedError);
      expect(factory).not.toHaveBeenCalled();
      return;
    }

    const request = client.request(ip, port, "requestData", { uuid: "requested" });
    queueMicrotask(() => {
      socket.emit("connect");
      socket.emit("data", validResponseFrame());
      socket.emit("end");
    });
    await expect(request).resolves.toMatchObject({ message: "sourceData" });
    expect(factory).toHaveBeenCalledTimes(1);
    expect(factory).toHaveBeenCalledWith(ip, port);
  });

  it("blocks offline public-client requests before any transport can open a socket", async () => {
    const factory = vi.fn(() => new FakeSocket() as unknown as Socket);
    const client = new OsmClient({
      approvedEndpoints: [{ ip: "203.0.113.8", tcpPort: 49007 }],
      tcpClient: new TcpClient({
        approvedEndpoints: [{ ip: "203.0.113.8", tcpPort: 49007 }],
        socketFactory: factory
      })
    });
    client.servers.upsert({
      serverUuid: "server", hostname: "fixture", ipAddress: "203.0.113.8", tcpPort: 49007,
      applicationVersion: "1.5.2", receiptTime: "2026-01-01T00:00:00Z"
    });
    client.sources.upsert({
      sourceUuid: "source", serverUuid: "server", objectName: "Measurement", stored: false
    });

    await expect(client.getSourceSettings("server", "source")).rejects.toThrow("Live mode is disabled");
    expect(factory).not.toHaveBeenCalled();
  });

  it("does not let a conflicting hello redirect the public client's approved endpoint", async () => {
    const discovery = new UdpDiscovery();
    const request = vi.fn().mockResolvedValue({
      api: "Open Sound Meter", version: "1.5.2", message: "sourceSettings", uuid: "source"
    });
    const client = new OsmClient({
      liveMode: true,
      approvedEndpoints: [{ ip: "127.0.0.1", tcpPort: 49007 }],
      discovery,
      tcpClient: { request } as unknown as TcpClient
    });
    const sendHello = (ip: string, port: number, sources: Array<{ uuid: string; objectName: string }>) => {
      discovery.handleDatagram(Buffer.from(JSON.stringify({
        api: "Open Sound Meter", version: "1.5.2", host: "fixture", message: "hello",
        uuid: "server", time: "22:00:00", port, sources, generator: "disable"
      })), { address: ip, family: "IPv4", port: 49007, size: 1 } as dgram.RemoteInfo);
    };

    sendHello("127.0.0.1", 49007, [{ uuid: "source", objectName: "Measurement" }]);
    sendHello("127.0.0.2", 49008, [{ uuid: "redirect", objectName: "Measurement" }]);
    await client.getSourceSettings("server", "source");

    expect(client.servers.get("server")).toMatchObject({ ipAddress: "127.0.0.1", tcpPort: 49007 });
    expect(client.sources.get("redirect", "server")).toBeUndefined();
    expect(request).toHaveBeenCalledWith(
      "127.0.0.1",
      49007,
      "requestChanged",
      expect.objectContaining({ uuid: "source" })
    );
    await client.stopDiscovery();
  });

  it("rejects unexpected UUID and message type responses", async () => {
    const socket = new FakeSocket();
    const client = new TcpClient({
      approvedEndpoints: [{ ip: "127.0.0.1", tcpPort: 49007 }],
      socketFactory: () => socket as unknown as Socket
    });
    const request = client.request("127.0.0.1", 49007, "requestData", {
      uuid: "requested", message: "requestData"
    });
    queueMicrotask(() => {
      socket.emit("connect");
      const response = Buffer.from(JSON.stringify({
        api: "Open Sound Meter", version: "1.5.2", message: "sourceData", uuid: "different"
      }));
      socket.emit("data", encodeFrame(qtCompress(response)));
    });
    await expect(request).rejects.toThrow("Unexpected response UUID");
  });

  it("supports request cancellation", async () => {
    const socket = new FakeSocket();
    const client = new TcpClient({
      approvedEndpoints: [{ ip: "127.0.0.1", tcpPort: 49007 }],
      socketFactory: () => socket as unknown as Socket
    });

    const controller = new AbortController();
    const request = client.request("127.0.0.1", 49007, "requestData", {}, controller.signal);
    controller.abort();
    await expect(request).rejects.toThrow("cancelled");
  });

  it("rejects malformed JSON and unexpected messages", async () => {
    for (const response of [
      Buffer.from("{"),
      Buffer.from(JSON.stringify({
        api: "Open Sound Meter", version: "1.5.2", message: "updated", uuid: "requested"
      }))
    ]) {
      const socket = new FakeSocket();
      const client = new TcpClient({
        approvedEndpoints: [{ ip: "127.0.0.1", tcpPort: 49007 }],
        socketFactory: () => socket as unknown as Socket
      });
      const request = client.request("127.0.0.1", 49007, "requestData", { uuid: "requested" });
      queueMicrotask(() => {
        socket.emit("connect");
        socket.emit("data", encodeFrame(qtCompress(response)));
      });
      await expect(request).rejects.toThrow();
    }
  });

  it("accepts exactly one complete response after normal connection termination", async () => {
    const socket = new FakeSocket();
    const client = new TcpClient({
      approvedEndpoints: [{ ip: "127.0.0.1", tcpPort: 49007 }],
      socketFactory: () => socket as unknown as Socket
    });
    const request = client.request("127.0.0.1", 49007, "requestData", { uuid: "requested" });
    queueMicrotask(() => {
      socket.emit("connect");
      socket.emit("data", validResponseFrame());
      socket.emit("end");
    });

    await expect(request).resolves.toMatchObject({ message: "sourceData", uuid: "requested" });
  });

  it("rejects two complete response frames in one chunk", async () => {
    const socket = new FakeSocket();
    const client = new TcpClient({
      approvedEndpoints: [{ ip: "127.0.0.1", tcpPort: 49007 }],
      socketFactory: () => socket as unknown as Socket
    });
    const request = client.request("127.0.0.1", 49007, "requestData", { uuid: "requested" });
    queueMicrotask(() => {
      socket.emit("connect");
      socket.emit("data", Buffer.concat([validResponseFrame(), validResponseFrame()]));
    });

    await expect(request).rejects.toThrow("Unexpected trailing bytes");
  });

  const trailingCases: Array<[string, Buffer]> = [
    ["partial second header", encodeFrame(Buffer.from("extra")).subarray(0, 2)],
    ["partial second payload", encodeFrame(Buffer.from("extra")).subarray(0, 6)],
    ["unexpected trailing bytes", Buffer.from([1, 2, 3])]
  ];

  it.each(trailingCases)("rejects a response followed by %s", async (_label, trailing) => {
    const socket = new FakeSocket();
    const client = new TcpClient({
      approvedEndpoints: [{ ip: "127.0.0.1", tcpPort: 49007 }],
      socketFactory: () => socket as unknown as Socket
    });
    const request = client.request("127.0.0.1", 49007, "requestData", { uuid: "requested" });
    queueMicrotask(() => {
      socket.emit("connect");
      socket.emit("data", Buffer.concat([validResponseFrame(), trailing]));
    });

    await expect(request).rejects.toThrow("Unexpected trailing bytes");
  });

  it("rejects additional data arriving in a subsequent chunk", async () => {
    const socket = new FakeSocket();
    const client = new TcpClient({
      approvedEndpoints: [{ ip: "127.0.0.1", tcpPort: 49007 }],
      socketFactory: () => socket as unknown as Socket
    });
    const request = client.request("127.0.0.1", 49007, "requestData", { uuid: "requested" });
    queueMicrotask(() => {
      socket.emit("connect");
      socket.emit("data", validResponseFrame());
      socket.emit("data", Buffer.from([1]));
    });

    await expect(request).rejects.toThrow("Unexpected trailing bytes");
  });

  it("reassembles fragmented valid responses before accepting connection end", async () => {
    const socket = new FakeSocket();
    const client = new TcpClient({
      approvedEndpoints: [{ ip: "127.0.0.1", tcpPort: 49007 }],
      socketFactory: () => socket as unknown as Socket
    });
    const request = client.request("127.0.0.1", 49007, "requestData", { uuid: "requested" });
    const frame = validResponseFrame();
    queueMicrotask(() => {
      socket.emit("connect");
      socket.emit("data", frame.subarray(0, 1));
      socket.emit("data", frame.subarray(1, 7));
      socket.emit("data", frame.subarray(7));
      socket.emit("end");
    });

    await expect(request).resolves.toMatchObject({ message: "sourceData", uuid: "requested" });
  });

  it("bounds the wait for peer connection termination", async () => {
    const socket = new FakeSocket();
    const client = new TcpClient({
      approvedEndpoints: [{ ip: "127.0.0.1", tcpPort: 49007 }],
      requestTimeoutMs: 20,
      socketFactory: () => socket as unknown as Socket
    });
    const request = client.request("127.0.0.1", 49007, "requestData", { uuid: "requested" });
    queueMicrotask(() => {
      socket.emit("connect");
      socket.emit("data", validResponseFrame());
    });

    await expect(request).rejects.toThrow("TCP request timeout");
  });
});
