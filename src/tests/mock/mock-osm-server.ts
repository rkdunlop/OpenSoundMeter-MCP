import dgram from "node:dgram";
import net from "node:net";
import { qtCompress } from "../../protocol/compression.js";
import { encodeFrame, FrameAccumulator } from "../../protocol/framing.js";

export interface MockOsmOptions {
  udpPort?: number;
  tcpPort?: number;
  host?: string;
  serverUuid?: string;
  measurementUuid?: string;
  storedUuid?: string;
  helloIntervalMs?: number;
}

export class MockOsmServer {
  private udp?: dgram.Socket;
  private tcp?: net.Server;
  private helloTimer?: NodeJS.Timeout;
  readonly options: Required<Omit<MockOsmOptions, "host">> & { host: string };

  constructor(options: MockOsmOptions = {}) {
    this.options = {
      udpPort: options.udpPort ?? 49007,
      tcpPort: options.tcpPort ?? 49007,
      host: options.host ?? "127.0.0.1",
      serverUuid: options.serverUuid ?? "00000000-0000-0000-0000-000000000001",
      measurementUuid: options.measurementUuid ?? "00000000-0000-0000-0000-000000000002",
      storedUuid: options.storedUuid ?? "00000000-0000-0000-0000-000000000003",
      helloIntervalMs: options.helloIntervalMs ?? 1000
    };
  }

  async start(): Promise<void> {
    await this.startTcp();
    await this.startUdp();
  }

  private startTcp(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.tcp = net.createServer((socket) => {
        const accumulator = new FrameAccumulator();
        socket.on("data", (chunk) => {
          try {
            for (const requestFrame of accumulator.push(Buffer.from(chunk))) {
              let request: Record<string, unknown>;
              try { request = JSON.parse(requestFrame.toString("utf8")) as Record<string, unknown>; }
              catch { socket.end(encodeFrame(qtCompress(Buffer.from("{}")))); continue; }
              const uuid = String(request.uuid ?? "");
              const message = String(request.message ?? "");
              let response: unknown;
              if (uuid !== this.options.measurementUuid && uuid !== this.options.storedUuid) {
                response = { api: "Open Sound Meter", version: "1.5.2", message: "error",
                  string: "source not found" };
              } else if (message === "requestChanged") {
                response = {
                  api: "Open Sound Meter", version: "1.5.2", message: "sourceSettings", uuid,
                  name: uuid === this.options.measurementUuid ? "Loopback Measurement" : "Stored Fixture",
                  active: true, sampleRate: 48000, mode: 12, dataChanel: 0, referenceChanel: 1,
                  delay: 0, estimated: 0, estimatedDelta: 0, gain: 0, offset: 0, polarity: 1,
                  average: 0, window: 0
                };
              } else if (message === "requestData") {
                const ftdata = Array.from({ length: 48 }, (_, i) => {
                  const frequency = 20 * 2 ** (i / 7);
                  const magnitude = 1 + 0.25 * Math.sin(i / 4);
                  const phase = 0.1 * i;
                  const coherence = i > 42 ? 0.45 : 0.98;
                  return [frequency, magnitude, magnitude, phase, coherence];
                });
                const timeData = Array.from({ length: 256 }, (_, i) => [i * 0.020833, i === 96 ? 1 : 0.01 * Math.sin(i)]);
                response = { api: "Open Sound Meter", version: "1.5.2", message: "sourceData",
                  uuid, ftdata, timeData };
              } else {
                response = { api: "Open Sound Meter", version: "1.5.2", message: "error",
                  string: "unsupported read-only request" };
              }
              const compressed = qtCompress(Buffer.from(JSON.stringify(response), "utf8"));
              const frame = encodeFrame(compressed);
              socket.write(frame.subarray(0, 2));
              socket.write(frame.subarray(2));
              socket.end();
            }
          } catch {
            socket.destroy();
          }
        });
      });
      this.tcp!.once("error", reject);
      this.tcp!.listen(this.options.tcpPort, this.options.host, () => resolve());
    });
  }

  private startUdp(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.udp = dgram.createSocket({ type: "udp4", reuseAddr: true });
      this.udp.once("error", reject);
      this.udp.bind(this.options.udpPort, "127.0.0.1", () => {
        this.udp!.removeAllListeners("error");
        const sendHello = () => {
          const hello = {
            api: "Open Sound Meter", version: "1.5.2", host: "mock-osm",
            message: "hello", uuid: this.options.serverUuid, time: new Date().toISOString(),
            port: this.options.tcpPort, multicast: "239.255.42.42",
            sources: [
              { uuid: this.options.measurementUuid, objectName: "Measurement" },
              { uuid: this.options.storedUuid, objectName: "Stored" }
            ],
            generator: "disable"
          };
          this.udp!.send(JSON.stringify(hello), this.options.udpPort, "127.0.0.1");
        };
        sendHello();
        this.helloTimer = setInterval(sendHello, this.options.helloIntervalMs);
        resolve();
      });
    });
  }

  async stop(): Promise<void> {
    if (this.helloTimer) clearInterval(this.helloTimer);
    await Promise.all([
      this.udp ? new Promise<void>((resolve) => this.udp!.close(() => resolve())) : Promise.resolve(),
      this.tcp ? new Promise<void>((resolve) => this.tcp!.close(() => resolve())) : Promise.resolve()
    ]);
  }
}
