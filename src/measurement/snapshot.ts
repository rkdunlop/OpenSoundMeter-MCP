export interface MeasurementSnapshot {
  snapshotSchemaVersion: "1";
  snapshotId: string;
  label?: string;
  microphonePositionLabel?: string;
  operatorNotes?: string;
  serverIdentity: { uuid: string; hostname: string; ipAddress: string; tcpPort: number; applicationVersion: string };
  sourceIdentity: { uuid: string; objectName: string; name?: string };
  rawSourceSettings: Record<string, unknown>;
  normalizedSourceSettings: Record<string, unknown>;
  rawFrequencyDomain: unknown[];
  normalizedFrequencyDomain: unknown[];
  rawTimeDomain: unknown[];
  normalizedTimeDomain: unknown[];
  levels: unknown | null;
  acquisition: {
    serverHelloTime: string | null;
    settingsRequestStart: string | null;
    settingsResponseReceipt: string | null;
    measurementRequestStart: string | null;
    measurementResponseReceipt: string | null;
    snapshotCompletion: string;
    retrievalTimeSpanMs: number | null;
    initialSettingsTimestamp: string | null;
    finalSettingsTimestamp: string | null;
    totalAcquisitionDurationMs: number | null;
    settingsComparisonResult: "match" | "change" | "missing" | "error";
    observedSourceChanges: string[];
  };
  freshnessClassification: string;
  captureTime: null;
  captureTimeKnown: false;
  calibrationStatus: "unknown";
  validationWarnings: string[];
  snapshotConsistencyStatus:
    | "no_relevant_settings_change_detected"
    | "potentially_inconsistent"
    | "unknown"
    | "incomplete";
  clientSoftwareVersion: string;
}
