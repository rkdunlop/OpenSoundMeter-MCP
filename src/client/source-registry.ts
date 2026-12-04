export interface SourceRecord {
  sourceUuid: string;
  serverUuid: string;
  objectName: string;
  lastNotificationTime?: string;
  lastReadyReadTime?: string;
  active?: boolean;
  stored: boolean;
  removed?: boolean;
  metadataStatus?: "complete" | "provisional";
  groupUuid?: string;
  changeTimes?: string[];
}

export class SourceRegistry {
  private readonly sources = new Map<string, SourceRecord>();
  private key(sourceUuid: string, serverUuid: string): string {
    return `${serverUuid}\u0000${sourceUuid}`;
  }

  upsert(source: SourceRecord): SourceRecord {
    this.sources.set(this.key(source.sourceUuid, source.serverUuid), source);
    return source;
  }

  get(sourceUuid: string, serverUuid?: string): SourceRecord | undefined {
    if (serverUuid !== undefined) return this.sources.get(this.key(sourceUuid, serverUuid));
    const matches = [...this.sources.values()].filter((source) => source.sourceUuid === sourceUuid);
    return matches.length === 1 ? matches[0] : undefined;
  }

  list(serverUuid?: string): SourceRecord[] {
    return [...this.sources.values()].filter((source) => !serverUuid || source.serverUuid === serverUuid);
  }

  remove(sourceUuid: string, serverUuid?: string): void {
    if (serverUuid !== undefined) {
      this.sources.delete(this.key(sourceUuid, serverUuid));
      return;
    }
    const matches = [...this.sources.entries()].filter(([, source]) => source.sourceUuid === sourceUuid);
    const match = matches[0];
    if (matches.length === 1 && match) this.sources.delete(match[0]);
  }
}
