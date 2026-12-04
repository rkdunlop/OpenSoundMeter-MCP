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

    const endpointKey = `${input.ipAddress}:${input.tcpPort}`;
    record.advertisedEndpoints.set(endpointKey, (record.advertisedEndpoints.get(endpointKey) ?? 0) + 1);
    record.conflictWarnings = record.advertisedEndpoints.size > 1
      ? ["Conflicting endpoint advertisements detected"] : [];
    const conflictingEndpoint = record.ipAddress !== input.ipAddress || record.tcpPort !== input.tcpPort;
    if (conflictingEndpoint) {
      record.conflictWarnings.push("Server UUID advertised inconsistent IP or TCP port");
      record.conflictWarnings.push("New advertisement differs from the approved/current server endpoint");
    }
    if (input.senderAddress && input.senderAddress !== input.ipAddress) {
      record.conflictWarnings.push("Hello sender address differs from advertised endpoint");
    }
    record.conflictWarnings = [...new Set(record.conflictWarnings)];
    if (conflictingEndpoint || (input.senderAddress && input.senderAddress !== input.ipAddress)) {
      return record;
    }

    record.lastSeen = now;
    record.hostname = input.hostname;
    record.ipAddress = input.ipAddress;
    record.tcpPort = input.tcpPort;
    record.applicationVersion = input.applicationVersion;
    record.compatibilityStatus = input.applicationVersion === "1.5.2" ? "compatible" : "unknown";
    if (input.sources !== undefined) {
      record.sources.clear();
      for (const source of input.sources) record.sources.set(source.uuid, source.objectName);
    }
    record.generatorAvailable = Boolean(input.generator && input.generator !== "disable");
    if (record.connectionStatus === "disconnected") record.connectionStatus = "discovered";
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
