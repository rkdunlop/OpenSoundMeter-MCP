import { randomUUID } from "node:crypto";
import { UdpDiscovery, type OsmNotification } from "../transport/udp-discovery.js";
import { TcpClient } from "../transport/tcp-client.js";
import { ServerRegistry, type DiscoveredServer } from "./server-registry.js";
import { SourceRegistry } from "./source-registry.js";
import { createReadOnlyRequest } from "../protocol/messages.js";
import { normalizeFrequencyData, normalizeImpulseData } from "../measurement/normalization.js";
import { classifyFreshness } from "../measurement/freshness.js";
import type { MeasurementSnapshot } from "../measurement/snapshot.js";
import { SnapshotStore } from "../storage/snapshot-store.js";
import { parseLevelNotification } from "../measurement/levels.js";
import { compareSnapshotSettings } from "../measurement/consistency.js";

export interface OsmClientOptions {
  liveMode?: boolean;
  approvedEndpoints?: Array<{ ip: string; tcpPort: number }>;
  staleThresholdMs?: number;
  udpInterfaceAddress?: string;
  udpPort?: number;
  requestTimeoutMs?: number;
  snapshotDirectory?: string;
  serverExpirationMs?: number;
  discovery?: Pick<UdpDiscovery, "onNotification" | "start" | "stop">;
  tcpClient?: TcpClient;
  now?: () => Date;
  tcpOnly?: boolean;
}

export interface MeasurementSnapshotOptions {
  label?: string;
  microphonePositionLabel?: string;
  operatorNotes?: string;
  outputDirectory?: string;
}

export class OsmClient {
  readonly servers = new ServerRegistry();
  readonly sources = new SourceRegistry();
  private readonly discovery: Pick<UdpDiscovery, "onNotification" | "start" | "stop">;
  private readonly tcp: TcpClient;
  private readonly levelListeners = new Set<(event: unknown) => void>();
  private readonly staleThresholdMs: number;
  private readonly serverExpirationMs: number;
  private readonly liveMode: boolean;
  private readonly approved = new Map<string, { ip: string; tcpPort: number }>();
  private expirationTimer?: NodeJS.Timeout;
  private unsubscribeDiscovery?: () => void;

  constructor(private readonly options: OsmClientOptions = {}) {
    this.liveMode = options.liveMode === true;
    this.staleThresholdMs = options.staleThresholdMs ?? 5_000;
    this.serverExpirationMs = options.serverExpirationMs ?? 5_000;
    if (!Number.isFinite(this.serverExpirationMs) || this.serverExpirationMs <= 0) {
      throw new RangeError("Server expiration threshold must be a positive finite duration");
    }
    this.discovery = options.discovery ?? (
      options.tcpOnly
        ? { onNotification: () => () => undefined, start: async () => undefined, stop: async () => undefined }
        : new UdpDiscovery({
            port: options.udpPort, interfaceAddress: options.udpInterfaceAddress, now: options.now
          })
    );
    for (const endpoint of options.approvedEndpoints ?? []) {
      this.approved.set(`${endpoint.ip}:${endpoint.tcpPort}`, endpoint);
    }
    this.tcp = options.tcpClient ?? new TcpClient({
      requestTimeoutMs: options.requestTimeoutMs,
      approvedEndpoints: this.liveMode ? options.approvedEndpoints : undefined
    });

    this.attachDiscovery();
  }

  private attachDiscovery(): void {
    this.unsubscribeDiscovery ??= this.discovery.onNotification((notification) => {
      this.handleDiscoveryNotification(notification);
    });
  }

  private handleDiscoveryNotification(notification: OsmNotification): void {
    if (notification.kind === "hello") {
      const value = notification.value;
      const server = this.servers.upsert({
        serverUuid: value.uuid,
        hostname: value.host,
        ipAddress: notification.rinfo.address,
        tcpPort: value.port,
        applicationVersion: value.version,
        receiptTime: notification.receiptTime,
        sources: value.sources,
        generator: value.generator,
        senderAddress: notification.rinfo.address
      });
      if (server.ipAddress !== notification.rinfo.address || server.tcpPort !== value.port) return;
      if (value.sources !== undefined) {
        const sourceIds = new Set(value.sources.map((source) => source.uuid));
        for (const source of this.sources.list(server.serverUuid)) {
          if (!sourceIds.has(source.sourceUuid)) this.sources.remove(source.sourceUuid, server.serverUuid);
        }
        for (const { uuid: sourceUuid, objectName } of value.sources) {
          const previous = this.sources.get(sourceUuid, server.serverUuid);
          this.sources.upsert({
            ...previous,
            sourceUuid,
            serverUuid: server.serverUuid,
            objectName,
            lastNotificationTime: notification.receiptTime,
            stored: objectName === "Stored",
            metadataStatus: "complete"
          });
        }
      }
      return;
    }

    const value = notification.value;
    if (!value.uuid) return;
    const server = this.servers.get(value.uuid);
    if (!server || server.connectionStatus === "disconnected" ||
        server.ipAddress !== notification.rinfo.address) return;

    let source = value.source ? this.sources.get(value.source, server.serverUuid) : undefined;
    if (value.message === "added" && value.source && value.objectName) {
      const data = value.data && typeof value.data === "object" && !Array.isArray(value.data)
        ? value.data as Record<string, unknown>
        : {};
      const groupUuid = typeof data.group === "string" ? data.group : undefined;
      source = this.sources.upsert({
        ...source,
        sourceUuid: value.source,
        serverUuid: server.serverUuid,
        objectName: value.objectName,
        lastNotificationTime: notification.receiptTime,
        stored: source?.stored ?? value.objectName === "Stored",
        metadataStatus: source?.metadataStatus ?? "provisional",
        groupUuid: groupUuid ?? source?.groupUuid,
        removed: undefined
      });
      server.sources.set(value.source, value.objectName);
    } else if (source && value.source) {
      source.lastNotificationTime = notification.receiptTime;
      if (value.message === "readyRead") source.lastReadyReadTime = notification.receiptTime;
      if (value.message === "changed") {
        source.changeTimes = [...(source.changeTimes ?? []), notification.receiptTime];
      }
      if (value.message === "removed") {
        source.removed = true;
        this.sources.remove(value.source, server.serverUuid);
        server.sources.delete(value.source);
        return;
      }
    }

    if (value.message === "levels" && source) {
      const parsed = parseLevelNotification({
        data: value.data,
        sourceUuid: value.source,
        serverUuid: server.serverUuid,
        localReceiptTimestamp: notification.receiptTime
      });
      for (const listener of this.levelListeners) listener(parsed);
    }
  }

  async discover(): Promise<DiscoveredServer[]> {
    this.attachDiscovery();
    await this.discovery.start();
    if (!this.expirationTimer) {
      this.expirationTimer = setInterval(() => {
        const now = this.options.now?.() ?? new Date();
        const staleBefore = new Date(now.getTime() - this.serverExpirationMs).toISOString();
        this.servers.expire(staleBefore);
      }, 1_000);
      this.expirationTimer.unref();
    }
    return this.servers.list();
  }

  async stopDiscovery(): Promise<void> {
    if (this.expirationTimer) clearInterval(this.expirationTimer);
    this.expirationTimer = undefined;
    this.unsubscribeDiscovery?.();
    this.unsubscribeDiscovery = undefined;
    await this.discovery.stop();
  }

  onLevels(listener: (event: unknown) => void): () => void {
    this.levelListeners.add(listener);
    return () => this.levelListeners.delete(listener);
  }

  listSources(serverUuid?: string) {
    return this.sources.list(serverUuid).filter((source) =>
      this.servers.get(source.serverUuid)?.connectionStatus !== "disconnected");
  }

  private assertLiveEndpoint(server: DiscoveredServer): { ip: string; tcpPort: number } {
    if (!this.liveMode) throw new Error("Live mode is disabled; use the mock server or explicit live mode");
    if (server.connectionStatus === "disconnected") throw new Error("Server is disconnected");
    const endpoint = { ip: server.ipAddress, tcpPort: server.tcpPort };
    if (!this.approved.has(`${endpoint.ip}:${endpoint.tcpPort}`)) {
      throw new Error(`Endpoint ${endpoint.ip}:${endpoint.tcpPort} is not approved`);
    }
    return endpoint;
  }

  async getSourceSettings(serverUuid: string, sourceUuid: string): Promise<Record<string, unknown>> {
    const server = this.servers.get(serverUuid);
    if (!server || server.connectionStatus === "disconnected") throw new Error("Unknown or expired server UUID");
    const source = this.sources.get(sourceUuid, serverUuid);
    if (!source) throw new Error("Unknown source UUID");
    const endpoint = this.assertLiveEndpoint(server);
    const request = createReadOnlyRequest(server.applicationVersion, "requestChanged", sourceUuid, source.objectName);
    const response = await this.tcp.request(endpoint.ip, endpoint.tcpPort, "requestChanged", request);
    if (!response || typeof response !== "object") throw new Error("Invalid source settings response");
    const record = response as Record<string, unknown>;
    if (record.message !== "sourceSettings") throw new Error("Unexpected source settings response");
    return record;
  }

  async getMeasurement(serverUuid: string, sourceUuid: string): Promise<{
    rawFrequencyDomain: unknown[];
    normalizedFrequencyDomain: ReturnType<typeof normalizeFrequencyData>;
    rawTimeDomain: unknown[];
    normalizedTimeDomain: ReturnType<typeof normalizeImpulseData>;
    rawResponse: Record<string, unknown>;
  }> {
    const server = this.servers.get(serverUuid);
    if (!server || server.connectionStatus === "disconnected") throw new Error("Unknown or expired server UUID");
    const source = this.sources.get(sourceUuid, serverUuid);
    if (!source) throw new Error("Unknown source UUID");
    const endpoint = this.assertLiveEndpoint(server);
    const request = createReadOnlyRequest(server.applicationVersion, "requestData", sourceUuid, source.objectName);
    const response = await this.tcp.request(endpoint.ip, endpoint.tcpPort, "requestData", request);
    if (!response || typeof response !== "object") throw new Error("Invalid source data response");
    const record = response as Record<string, unknown>;
    if (record.message === "error") throw new Error(String(record.string ?? "OSM returned an error"));
    if (record.message !== "sourceData") throw new Error("Unexpected source data response");
    const ftdata = Array.isArray(record.ftdata) ? record.ftdata : [];
    const timeData = Array.isArray(record.timeData) ? record.timeData : [];
    return {
      rawFrequencyDomain: ftdata,
      normalizedFrequencyDomain: normalizeFrequencyData(ftdata),
      rawTimeDomain: timeData,
      normalizedTimeDomain: normalizeImpulseData(timeData),
      rawResponse: record
    };
  }

  async createSnapshot(
    serverUuid: string,
    sourceUuid: string,
    options: MeasurementSnapshotOptions = {}
  ): Promise<{ snapshot: MeasurementSnapshot; path?: string }> {
    const server = this.servers.get(serverUuid);
    const source = this.sources.get(sourceUuid, serverUuid);
    if (!server || !source) throw new Error("Unknown server or source");
    const now = () => (this.options.now?.() ?? new Date()).toISOString();
    source.changeTimes = [];
    const settingsStart = now();
    const settings: Record<string, unknown> = await this.getSourceSettings(serverUuid, sourceUuid);
    const settingsResponse = now();
    const measurementStart = now();
    let measurement;
    let measurementError: unknown;
    try {
      measurement = await this.getMeasurement(serverUuid, sourceUuid);
    } catch (error) {
      measurementError = error;
    }
    const measurementResponse = measurementError ? null : now();
    let finalSettings: Record<string, unknown> | null = null;
    let finalSettingsError: unknown;
    if (!measurementError) {
      try {
        finalSettings = await this.getSourceSettings(serverUuid, sourceUuid);
      } catch (error) {
        finalSettingsError = error;
      }
    }
    const finalSettingsTimestamp = finalSettings ? now() : null;
    const snapshotCompletion = now();
    if (measurementError) {
      throw measurementError;
    }
    if (!measurement) throw new Error("Measurement retrieval did not return a result");

    const consistencyResult = compareSnapshotSettings({
      initialSettings: settings,
      finalSettings,
      finalSettingsError,
      sourceRemoved: source.removed,
      sourceChangeTimes: source.changeTimes,
      serverDisconnected: server.connectionStatus === "disconnected"
    });
    const consistency = consistencyResult.status;
    const settingsComparison = consistencyResult.settingsComparison;
    const freshness = classifyFreshness({
      now: snapshotCompletion,
      serverLastSeen: server.lastSeen,
      sourceLastNotification: source.lastNotificationTime,
      sourceLastReadyRead: source.lastReadyReadTime,
      captureTimeUnknown: true,
      active: typeof settings.active === "boolean" ? settings.active : undefined,
      stored: source.stored,
      disconnected: server.connectionStatus === "disconnected",
      staleThresholdMs: this.staleThresholdMs
    });
    const snapshot: MeasurementSnapshot = {
      snapshotSchemaVersion: "1",
      snapshotId: randomUUID(),
      label: options.label,
      microphonePositionLabel: options.microphonePositionLabel,
      operatorNotes: options.operatorNotes,
      serverIdentity: {
        uuid: server.serverUuid, hostname: server.hostname, ipAddress: server.ipAddress,
        tcpPort: server.tcpPort, applicationVersion: server.applicationVersion
      },
      sourceIdentity: { uuid: source.sourceUuid, objectName: source.objectName,
        name: typeof settings.name === "string" ? settings.name : undefined },
      rawSourceSettings: settings,
      normalizedSourceSettings: {
        name: settings.name,
        active: settings.active,
        sampleRate: settings.sampleRate,
        measurementChannel: settings.dataChanel,
        referenceChannel: settings.referenceChanel,
        delay: settings.delay,
        estimatedDelay: settings.estimated,
        estimatedDelta: settings.estimatedDelta,
        gain: settings.gain,
        offset: settings.offset,
        polarity: settings.polarity,
        average: settings.average,
        fftMode: settings.mode,
        window: settings.window
      },
      rawFrequencyDomain: measurement.rawFrequencyDomain,
      normalizedFrequencyDomain: measurement.normalizedFrequencyDomain,
      rawTimeDomain: measurement.rawTimeDomain,
      normalizedTimeDomain: measurement.normalizedTimeDomain,
      levels: null,
      acquisition: {
        serverHelloTime: server.lastSeen,
        settingsRequestStart: settingsStart,
        settingsResponseReceipt: settingsResponse,
        measurementRequestStart: measurementStart,
        measurementResponseReceipt: measurementResponse,
        snapshotCompletion,
        retrievalTimeSpanMs: Date.parse(snapshotCompletion) - Date.parse(settingsStart),
        initialSettingsTimestamp: settingsResponse,
        finalSettingsTimestamp,
        totalAcquisitionDurationMs: Date.parse(snapshotCompletion) - Date.parse(settingsStart),
        settingsComparisonResult: settingsComparison,
        observedSourceChanges: [...(source.changeTimes ?? [])]
      },
      freshnessClassification: freshness.classification,
      captureTime: null,
      captureTimeKnown: false,
      calibrationStatus: "unknown",
      validationWarnings: [
        ...freshness.warnings,
        ...consistencyResult.warnings
      ],
      snapshotConsistencyStatus: consistency,
      clientSoftwareVersion: "0.2.0"
    };
    const directory = options.outputDirectory ?? this.options.snapshotDirectory;
    if (!directory) return { snapshot };
    const path = await new SnapshotStore(directory).save(snapshot);
    return { snapshot, path };
  }
}
