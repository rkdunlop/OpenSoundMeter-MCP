import dgram from "node:dgram";
import os from "node:os";
import { helloSchema, notificationSchema } from "../protocol/schemas.js";

export const OSM_MULTICAST_GROUP = "239.255.42.42";
export const OSM_DEFAULT_PORT = 49007;

export type OsmNotification =
  | { kind: "hello"; value: ReturnType<typeof helloSchema.parse>; rinfo: dgram.RemoteInfo; receiptTime: string }
  | { kind: "notification"; value: ReturnType<typeof notificationSchema.parse>; rinfo: dgram.RemoteInfo; receiptTime: string };

export class UdpDiscovery {
  private socket?: dgram.Socket;
  private readonly handlers = new Set<(message: OsmNotification) => void>();

  constructor(
    private readonly options: {
      port?: number;
      multicastGroup?: string;
      interfaceAddress?: string;
      now?: () => Date;
    } = {}
  ) {}

  onNotification(handler: (message: OsmNotification) => void): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  async start(): Promise<void> {
    if (this.socket) return;
    const port = this.options.port ?? OSM_DEFAULT_PORT;
    const group = this.options.multicastGroup ?? OSM_MULTICAST_GROUP;
    this.socket = dgram.createSocket({ type: "udp4", reuseAddr: true });
    await new Promise<void>((resolve, reject) => {
      this.socket!.once("error", reject);
      this.socket!.bind(port, "0.0.0.0", () => {
        this.socket!.setMulticastLoopback(false);
        const iface = this.options.interfaceAddress ?? this.findInterfaceAddress();
        if (iface) this.socket!.addMembership(group, iface);
        this.socket!.removeAllListeners("error");
        resolve();
      });
    });
    this.socket.on("message", (data, rinfo) => this.handleDatagram(data, rinfo));
  }

  private findInterfaceAddress(): string | undefined {
    for (const entries of Object.values(os.networkInterfaces())) {
      for (const entry of entries ?? []) {
        if (entry.family === "IPv4" && !entry.internal) return entry.address;
      }
    }
    return undefined;
  }

  public handleDatagram(data: Buffer, rinfo: dgram.RemoteInfo): void {
    let parsed: unknown;
    try {
      parsed = JSON.parse(data.toString("utf8"));
    } catch {
      return;
    }
    if (!parsed || typeof parsed !== "object" || !("message" in parsed)) return;
    const message = parsed as { message?: unknown };
    const receiptTime = (this.options.now?.() ?? new Date()).toISOString();
    try {
      if (message.message === "hello") {
        const value = helloSchema.parse(parsed);
        const notification: OsmNotification = { kind: "hello", value, rinfo, receiptTime };
        for (const handler of this.handlers) handler(notification);
      } else {
        const value = notificationSchema.parse(parsed);
        const notification: OsmNotification = { kind: "notification", value, rinfo, receiptTime };
        for (const handler of this.handlers) handler(notification);
      }
    } catch {
      return;
    }
  }

  async stop(): Promise<void> {
    if (!this.socket) return;
    await new Promise<void>((resolve) => this.socket!.close(() => resolve()));
    this.socket = undefined;
  }
}
