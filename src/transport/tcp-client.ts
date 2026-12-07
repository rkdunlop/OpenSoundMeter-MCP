import net from "node:net";
import type { Socket } from "node:net";
import { encodeFrame, FrameAccumulator } from "../protocol/framing.js";
import { qtDecompress } from "../protocol/compression.js";
import { assertReadOnlyMessage, serializeOutboundPayload, type ReadOnlyMessage } from "../protocol/messages.js";
import { RESOURCE_POLICY } from "../protocol/resource-policy.js";

export interface TcpClientOptions {
  connectionTimeoutMs?: number;
  requestTimeoutMs?: number;
  maxCompressedPayloadBytes?: number;
  maxDecompressedPayloadBytes?: number;
  approvedEndpoint?: { ip: string; tcpPort: number };
  approvedEndpoints?: Array<{ ip: string; tcpPort: number }>;
  socketFactory?: (ip: string, tcpPort: number) => Socket;
  fixtureRecorder?: { record(responseFrame: Buffer): void | Promise<void> };
  maxConcurrentRequests?: number;
}

export class EndpointNotApprovedError extends Error {
  constructor(ip: string, port: number) {
    super(`Endpoint ${ip}:${port} is not explicitly approved`);
    this.name = "EndpointNotApprovedError";
  }
}

export class TcpClient {
  private inFlight = 0;
  constructor(private readonly options: TcpClientOptions = {}) {}

  async request(
    ip: string,
    tcpPort: number,
    message: ReadOnlyMessage,
    payload: object,
    signal?: AbortSignal
  ): Promise<unknown> {
    assertReadOnlyMessage(message);
    const json = serializeOutboundPayload(payload);
    const maxConcurrent = this.options.maxConcurrentRequests ?? RESOURCE_POLICY.concurrentRequests;
    if (this.inFlight >= maxConcurrent) {
      throw new Error(`Concurrent TCP request limit exceeded: ${maxConcurrent}`);
    }
    this.inFlight += 1;
    let released = false;
    const release = () => {
      if (!released) {
        released = true;
        this.inFlight -= 1;
      }
    };
    const approvedEndpoints = this.options.approvedEndpoints ?? (
      this.options.approvedEndpoint ? [this.options.approvedEndpoint] : []
    );
    if (!approvedEndpoints.some((approved) => approved.ip === ip && approved.tcpPort === tcpPort)) {
      release();
      throw new EndpointNotApprovedError(ip, tcpPort);
    }

    const connectionTimeout = this.options.connectionTimeoutMs ?? 10_000;
    const requestTimeout = this.options.requestTimeoutMs ?? 10_000;
    const policy = message === "requestChanged"
      ? RESOURCE_POLICY.requestChanged
      : RESOURCE_POLICY.requestData;
    const maxCompressed = this.options.maxCompressedPayloadBytes ?? policy.compressedPayloadBytes;
    const maxDecompressed = this.options.maxDecompressedPayloadBytes ?? policy.decompressedPayloadBytes;
    const accumulator = new FrameAccumulator(maxCompressed);

    return await new Promise<unknown>((resolve, reject) => {
      const socket = this.options.socketFactory
        ? this.options.socketFactory(ip, tcpPort)
        : net.createConnection({ host: ip, port: tcpPort });
      let settled = false;
      let response: unknown;
      let hasResponse = false;
      function finish(callback: () => void): void {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        signal?.removeEventListener("abort", cancel);
        socket.destroy();
        release();
        callback();
      }
      const timeout = setTimeout(() => finish(() => reject(new Error("TCP request timeout"))), requestTimeout);
      const cancel = () => finish(() => reject(new Error("TCP request cancelled")));
      if (signal?.aborted) {
        cancel();
        return;
      }
      signal?.addEventListener("abort", cancel, { once: true });

      socket.setTimeout(connectionTimeout);

      socket.once("connect", () => socket.write(encodeFrame(json)));
      socket.on("timeout", () => finish(() => reject(new Error("TCP connection timeout"))));
      socket.on("error", (error) => finish(() => reject(error)));
      socket.on("close", () => finish(() => reject(new Error("TCP connection closed before a response"))));
      socket.once("end", () => {
        if (!hasResponse) {
          finish(() => reject(new Error("TCP connection ended before a response")));
          return;
        }
        finish(() => resolve(response));
      });
      socket.on("data", (chunk) => {
        try {
          if (hasResponse) throw new Error("Unexpected trailing bytes after TCP response");
          const frames = accumulator.push(chunk);
          if (frames.length > 1 || (frames.length > 0 && accumulator.pendingLength() > 0)) {
            throw new Error("Unexpected trailing bytes after TCP response");
          }
          const frame = frames[0];
          if (frame === undefined) return;
          if (frame.length === 0) {
            response = null;
            hasResponse = true;
            return;
          }
          if (this.options.fixtureRecorder) {
            const recording = this.options.fixtureRecorder.record(frame);
            if (recording instanceof Promise) {
              throw new Error("Fixture recording must complete synchronously in the socket data handler");
            }
          }
          const plain = qtDecompress(frame, maxDecompressed, maxCompressed);
          if (plain.length === 0) {
            response = null;
            hasResponse = true;
            return;
          }
          const parsed = JSON.parse(plain.toString("utf8")) as unknown;
          if (!parsed || typeof parsed !== "object") {
            throw new Error("TCP response is not a JSON object");
          }
          const record = parsed as Record<string, unknown>;
          const requestedUuid = typeof payload === "object" && payload !== null
            ? String((payload as Record<string, unknown>).uuid ?? "")
            : "";
          if (typeof record.uuid === "string" && requestedUuid && record.uuid !== requestedUuid) {
            throw new Error(`Unexpected response UUID: ${record.uuid}`);
          }
          if (record.message !== "sourceSettings" && record.message !== "sourceData" &&
              record.message !== "error") {
            throw new Error(`Unexpected response message type: ${String(record.message)}`);
          }
          if (record.message === "error") {
            throw new Error(String(record.string ?? "OSM returned an error"));
          }
          response = record;
          hasResponse = true;
        } catch (error) {
          finish(() => reject(error));
        }
      });
    });
  }
}
