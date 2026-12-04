import net from "node:net";
import type { Socket } from "node:net";
import { encodeFrame, FrameAccumulator } from "../protocol/framing.js";
import { qtDecompress } from "../protocol/compression.js";
import { assertReadOnlyMessage, type ReadOnlyMessage } from "../protocol/messages.js";

export interface TcpClientOptions {
  connectionTimeoutMs?: number;
  requestTimeoutMs?: number;
  maxCompressedPayloadBytes?: number;
  maxDecompressedPayloadBytes?: number;
  approvedEndpoint?: { ip: string; tcpPort: number };
  approvedEndpoints?: Array<{ ip: string; tcpPort: number }>;
  socketFactory?: (ip: string, tcpPort: number) => Socket;
}

export class EndpointNotApprovedError extends Error {
  constructor(ip: string, port: number) {
    super(`Endpoint ${ip}:${port} is not explicitly approved`);
    this.name = "EndpointNotApprovedError";
  }
}

export class TcpClient {
  constructor(private readonly options: TcpClientOptions = {}) {}

  async request(
    ip: string,
    tcpPort: number,
    message: ReadOnlyMessage,
    payload: object,
    signal?: AbortSignal
  ): Promise<unknown> {
    assertReadOnlyMessage(message);
    const approvedEndpoints = this.options.approvedEndpoints ?? (
      this.options.approvedEndpoint ? [this.options.approvedEndpoint] : []
    );
    if (!approvedEndpoints.some((approved) => approved.ip === ip && approved.tcpPort === tcpPort)) {
      throw new EndpointNotApprovedError(ip, tcpPort);
    }

    const json = Buffer.from(JSON.stringify(payload), "utf8");
    const connectionTimeout = this.options.connectionTimeoutMs ?? 10_000;
    const requestTimeout = this.options.requestTimeoutMs ?? 10_000;
    const accumulator = new FrameAccumulator(this.options.maxCompressedPayloadBytes ?? 16 * 1024 * 1024);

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
          const frames = accumulator.push(Buffer.from(chunk));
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
          const plain = qtDecompress(frame, this.options.maxDecompressedPayloadBytes ?? 16 * 1024 * 1024);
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
