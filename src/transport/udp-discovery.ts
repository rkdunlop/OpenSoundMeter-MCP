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
      socketFactory?: () => dgram.Socket;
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
    const socket = this.options.socketFactory?.() ?? dgram.createSocket({ type: "udp4", reuseAddr: true });
    this.socket = socket;
    try {
      await new Promise<void>((resolve, reject) => {
        const onError = (error: Error) => {
          socket.off("error", onError);
          reject(error);
        };
        socket.once("error", onError);
        socket.bind(port, "0.0.0.0", () => {
          socket.off("error", onError);
          try {
            socket.setMulticastLoopback(false);
            const iface = this.options.interfaceAddress ?? this.findInterfaceAddress();
            if (iface) socket.addMembership(group, iface);
            resolve();
          } catch (error) {
            reject(error);
          }
        });
      });
    } catch (error) {
      this.socket = undefined;
      socket.close();
      throw error;
    }
    socket.on("message", (data, rinfo) => this.handleDatagram(data, rinfo));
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
    const socket = this.socket;
    this.socket = undefined;
    await new Promise<void>((resolve) => socket.close(() => resolve()));
  }
}
