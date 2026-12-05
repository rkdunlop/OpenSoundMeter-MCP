export class BoundedDiagnostics {
  private readonly records: unknown[] = [];

  constructor(private readonly outputQuotaBytes = 64 * 1024) {}

  record(stage: string, fields: Record<string, unknown> = {}): void {
    const record = { stage, timestamp: new Date().toISOString(), ...fields };
    const serialized = JSON.stringify(record);
    if (Buffer.byteLength(serialized, "utf8") >
      this.outputQuotaBytes - Buffer.byteLength(JSON.stringify(this.records), "utf8")) {
      throw new Error(`Diagnostic output quota exceeded: ${this.outputQuotaBytes}`);
    }
    this.records.push(record);
  }

  snapshot(): unknown[] {
    return [...this.records];
  }
}
