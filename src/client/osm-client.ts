import { randomUUID } from "node:crypto";
import { UdpDiscovery } from "../transport/udp-discovery.js";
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
  tcpClient?: TcpClient;
  now?: () => Date;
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
  private readonly discovery: UdpDiscovery;
  private readonly tcp: TcpClient;
  private readonly levelListeners = new Set<(event: unknown) => void>();
  private readonly staleThresholdMs: number;
  private readonly liveMode: boolean;
  private readonly approved = new Map<string, { ip: string; tcpPort: number }>();

  constructor(private readonly options: OsmClientOptions = {}) {
    this.liveMode = options.liveMode === true;
    this.staleThresholdMs = options.staleThresholdMs ?? 5_000;
    this.discovery = new UdpDiscovery({
      port: options.udpPort,
      interfaceAddress: options.udpInterfaceAddress,
      now: options.now
    });
    for (const endpoint of options.approvedEndpoints ?? []) {
      this.approved.set(`${endpoint.ip}:${endpoint.tcpPort}`, endpoint);
    }
    this.tcp = options.tcpClient ?? new TcpClient({
      requestTimeoutMs: options.requestTimeoutMs,
      approvedEndpoints: this.liveMode ? options.approvedEndpoints : undefined
    });

    this.discovery.onNotification((notification) => {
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
        for (const [sourceUuid, objectName] of server.sources) {
          this.sources.upsert({
            sourceUuid, serverUuid: server.serverUuid, objectName,
            lastNotificationTime: notification.receiptTime, stored: objectName === "Stored"
          });
        }
      } else {
        const value = notification.value;
        if (value.source) {
          const source = this.sources.get(value.source);
          if (source) {
            source.lastNotificationTime = notification.receiptTime;
            if (value.message === "readyRead") source.lastReadyReadTime = notification.receiptTime;
            if (value.message === "changed") {
              source.changeTimes = [...(source.changeTimes ?? []), notification.receiptTime];
            }
            if (value.message === "removed") {
              source.removed = true;
              source.lastNotificationTime = notification.receiptTime;
              this.sources.remove(value.source);
            }
            if (value.message === "added") {
              source.removed = false;
              source.lastNotificationTime = notification.receiptTime;
              if (value.objectName) source.objectName = value.objectName;
            }
          }
        }
        if (value.message === "levels") {
          const parsed = parseLevelNotification({
            data: value.data,
            sourceUuid: value.source,
            serverUuid: value.uuid,
            localReceiptTimestamp: notification.receiptTime
          });
          for (const listener of this.levelListeners) listener(parsed);
        }
      }
    });
  }

  async discover(): Promise<DiscoveredServer[]> {
    await this.discovery.start();
    return this.servers.list();
  }

  async stopDiscovery(): Promise<void> { await this.discovery.stop(); }

  onLevels(listener: (event: unknown) => void): () => void {
    this.levelListeners.add(listener);
    return () => this.levelListeners.delete(listener);
  }

  listSources(serverUuid?: string) { return this.sources.list(serverUuid); }

  private assertLiveEndpoint(server: DiscoveredServer): { ip: string; tcpPort: number } {
    if (!this.liveMode) throw new Error("Live mode is disabled; use the mock server or explicit live mode");
    const endpoint = { ip: server.ipAddress, tcpPort: server.tcpPort };
    if (!this.approved.has(`${endpoint.ip}:${endpoint.tcpPort}`)) {
      throw new Error(`Endpoint ${endpoint.ip}:${endpoint.tcpPort} is not approved`);
    }
    return endpoint;
  }

  async getSourceSettings(serverUuid: string, sourceUuid: string): Promise<Record<string, unknown>> {
    const server = this.servers.get(serverUuid);
    if (!server) throw new Error("Unknown or expired server UUID");
    const source = this.sources.get(sourceUuid);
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
    if (!server) throw new Error("Unknown or expired server UUID");
    const source = this.sources.get(sourceUuid);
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
    const source = this.sources.get(sourceUuid);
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
      sourceChangeTimes: source.changeTimes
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
