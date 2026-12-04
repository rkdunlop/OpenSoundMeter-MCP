import { describe, expect, it, vi } from "vitest";
import { EventEmitter } from "node:events";
import dgram from "node:dgram";
import { UdpDiscovery } from "../../src/transport/udp-discovery.js";

class FakeDatagramSocket extends EventEmitter {
  bind = vi.fn((_port: number, _address: string, callback: () => void) => callback());
  setMulticastLoopback = vi.fn();
  addMembership = vi.fn();
  close = vi.fn((callback?: () => void) => callback?.());
}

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
    discovery.handleDatagram(Buffer.from(JSON.stringify({
      api: "Open Sound Meter", version: "1.5.2", message: "unrecognized"
    })), rinfo);
    expect(received).toHaveLength(2);
  });

  it("starts once, joins the requested interface, and closes cleanly", async () => {
    const socket = new FakeDatagramSocket();
    const socketFactory = vi.fn(() => socket as unknown as dgram.Socket);
    const discovery = new UdpDiscovery({
      port: 49123,
      multicastGroup: "239.255.42.42",
      interfaceAddress: "127.0.0.1",
      socketFactory
    });

    await discovery.start();
    await discovery.start();
    expect(socketFactory).toHaveBeenCalledTimes(1);
    expect(socket.bind).toHaveBeenCalledTimes(1);
    expect(socket.addMembership).toHaveBeenCalledWith("239.255.42.42", "127.0.0.1");
    await discovery.stop();
    expect(socket.close).toHaveBeenCalledTimes(1);
    await discovery.stop();
  });

  it("releases a failed socket bind and permits a later start", async () => {
    const failedSocket = new FakeDatagramSocket();
    failedSocket.bind = vi.fn(() => {
      queueMicrotask(() => failedSocket.emit("error", new Error("bind failed")));
    });
    const readySocket = new FakeDatagramSocket();
    const sockets = [failedSocket, readySocket];
    const socketFactory = vi.fn(() => sockets.shift() as unknown as dgram.Socket);
    const discovery = new UdpDiscovery({ interfaceAddress: "127.0.0.1", socketFactory });

    await expect(discovery.start()).rejects.toThrow("bind failed");
    expect(failedSocket.close).toHaveBeenCalledTimes(1);
    await discovery.start();
    expect(socketFactory).toHaveBeenCalledTimes(2);
    await discovery.stop();
  });
});
