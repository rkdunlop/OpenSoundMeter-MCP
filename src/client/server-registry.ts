export interface DiscoveredServer {
  serverUuid: string;
  hostname: string;
  ipAddress: string;
  tcpPort: number;
  applicationVersion: string;
  firstSeen: string;
  lastSeen: string;
  connectionStatus: "discovered" | "connected" | "disconnected";
  sources: Map<string, string>;
  generatorAvailable: boolean;
  compatibilityStatus: "pinned" | "compatible" | "unknown" | "unsupported";
  advertisedEndpoints: Map<string, number>;
  conflictWarnings: string[];
}

export class ServerRegistry {
  private readonly servers = new Map<string, DiscoveredServer>();

  upsert(input: {
    serverUuid: string; hostname: string; ipAddress: string; tcpPort: number;
    applicationVersion: string; receiptTime: string; sources?: Array<{uuid: string; objectName: string}>;
    generator?: string; senderAddress?: string;
  }): DiscoveredServer {
    const now = input.receiptTime;
    let record = this.servers.get(input.serverUuid);
    if (!record) {
      record = {
        serverUuid: input.serverUuid, hostname: input.hostname, ipAddress: input.ipAddress,
        tcpPort: input.tcpPort, applicationVersion: input.applicationVersion, firstSeen: now, lastSeen: now,
        connectionStatus: "discovered", sources: new Map(), generatorAvailable: false,
        compatibilityStatus: input.applicationVersion === "1.5.2" ? "compatible" : "unknown",
        advertisedEndpoints: new Map(), conflictWarnings: []
      };
      this.servers.set(input.serverUuid, record);
    }

    record.lastSeen = now;
    record.hostname = input.hostname;
    record.applicationVersion = input.applicationVersion;
    record.compatibilityStatus = input.applicationVersion === "1.5.2" ? "compatible" : "unknown";
    record.sources.clear();
    for (const source of input.sources ?? []) record.sources.set(source.uuid, source.objectName);
    record.generatorAvailable = Boolean(input.generator && input.generator !== "disable");

    const endpointKey = `${input.ipAddress}:${input.tcpPort}`;
    record.advertisedEndpoints.set(endpointKey, 1);
    record.conflictWarnings = record.advertisedEndpoints.size > 1
      ? ["Conflicting endpoint advertisements detected"] : [];
    if (record.ipAddress !== input.ipAddress || record.tcpPort !== input.tcpPort) {
      record.conflictWarnings.push("Server UUID advertised inconsistent IP or TCP port");
    }
    if (record.ipAddress !== input.ipAddress || record.tcpPort !== input.tcpPort) {
      record.conflictWarnings = [...new Set([
        ...record.conflictWarnings,
        "New advertisement differs from the approved/current server endpoint"
      ])];
    } else {
      record.ipAddress = input.ipAddress;
      record.tcpPort = input.tcpPort;
    }
    if (input.senderAddress && input.senderAddress !== input.ipAddress) {
      record.conflictWarnings = [...new Set([
        ...record.conflictWarnings,
        "Hello sender address differs from advertised endpoint"
      ])];
    }
    return record;
  }

  get(serverUuid: string): DiscoveredServer | undefined { return this.servers.get(serverUuid); }
  markDisconnected(serverUuid: string): void {
    const server = this.servers.get(serverUuid);
    if (server) server.connectionStatus = "disconnected";
  }
  markConnected(serverUuid: string): void {
    const server = this.servers.get(serverUuid);
    if (server) server.connectionStatus = "connected";
  }
  list(): DiscoveredServer[] { return [...this.servers.values()]; }
  expire(staleBefore: string): DiscoveredServer[] {
    const cutoff = Date.parse(staleBefore);
    const expired = [...this.servers.values()].filter((server) => Date.parse(server.lastSeen) < cutoff);
    for (const server of expired) server.connectionStatus = "disconnected";
    return expired;
  }
  remove(serverUuid: string): void { this.servers.delete(serverUuid); }
}
