export interface SourceRecord {
  sourceUuid: string;
  serverUuid: string;
  objectName: string;
  lastNotificationTime?: string;
  lastReadyReadTime?: string;
  active?: boolean;
  stored: boolean;
  removed?: boolean;
  changeTimes?: string[];
}

export class SourceRegistry {
  private readonly sources = new Map<string, SourceRecord>();
  upsert(source: SourceRecord): SourceRecord {
    this.sources.set(source.sourceUuid, source);
    return source;
  }
  get(sourceUuid: string): SourceRecord | undefined { return this.sources.get(sourceUuid); }
  list(serverUuid?: string): SourceRecord[] {
    return [...this.sources.values()].filter((source) => !serverUuid || source.serverUuid === serverUuid);
  }
  remove(sourceUuid: string): void { this.sources.delete(sourceUuid); }
}
