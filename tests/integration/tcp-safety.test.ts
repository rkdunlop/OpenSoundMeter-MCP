import { EventEmitter } from "node:events";
import type { Socket } from "node:net";
import { describe, expect, it, vi } from "vitest";
import { TcpClient, EndpointNotApprovedError } from "../../src/transport/tcp-client.js";
import { ReadOnlyViolationError } from "../../src/protocol/messages.js";
import { encodeFrame } from "../../src/protocol/framing.js";
import { qtCompress } from "../../src/protocol/compression.js";

class FakeSocket extends EventEmitter {
  setTimeout = vi.fn();
  destroy = vi.fn();
  write = vi.fn();
  end = vi.fn();
}

describe("TCP safety", () => {
  it("never creates a socket for a prohibited or unapproved request", async () => {
    const factory = vi.fn();
    const client = new TcpClient({ approvedEndpoints: [{ ip: "127.0.0.1", tcpPort: 49007 }], socketFactory: factory });
    await expect(client.request("127.0.0.1", 49007, "update" as "requestData", {})).rejects.toBeInstanceOf(ReadOnlyViolationError);
    await expect(client.request("127.0.0.2", 49007, "requestData", {})).rejects.toBeInstanceOf(EndpointNotApprovedError);
    expect(factory).not.toHaveBeenCalled();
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
});
