export type SnapshotConsistencyStatus =
  | "no_relevant_settings_change_detected"
  | "potentially_inconsistent"
  | "unknown"
  | "incomplete";

export type SettingsComparisonResult = "match" | "change" | "missing" | "error";

const relevantKeys = [
  "uuid", "name", "active", "sampleRate", "mode", "dataChanel", "referenceChanel",
  "average", "window", "delay", "polarity", "gain", "offset",
  "calibrationLoaded", "calibration", "estimated", "estimatedDelta"
] as const;

export function canonicalSettings(settings: Record<string, unknown>): string {
  return JSON.stringify(Object.fromEntries(relevantKeys
    .filter((key) => Object.prototype.hasOwnProperty.call(settings, key))
    .map((key) => [key, settings[key]])));
}

export function compareSnapshotSettings(input: {
  initialSettings: Record<string, unknown> | null;
  finalSettings: Record<string, unknown> | null;
  finalSettingsError?: unknown;
  sourceRemoved?: boolean;
  sourceChangeTimes?: string[];
  serverDisconnected?: boolean;
}): {
  status: SnapshotConsistencyStatus;
  settingsComparison: SettingsComparisonResult;
  warnings: string[];
} {
  const warnings: string[] = [];
  if (input.sourceRemoved) warnings.push("Source was removed during acquisition");
  if ((input.sourceChangeTimes?.length ?? 0) > 0) warnings.push("Source changed during acquisition");
  if (input.serverDisconnected) warnings.push("Server disconnected during acquisition");
  if (input.finalSettingsError) {
    warnings.push(`Final settings retrieval failed: ${String(input.finalSettingsError)}`);
  }
  if (!input.initialSettings) {
    return { status: "incomplete", settingsComparison: "missing", warnings };
  }
  if (!input.finalSettings) {
    return {
      status: input.finalSettingsError || input.serverDisconnected ? "incomplete" : "unknown",
      settingsComparison: input.finalSettingsError ? "error" : "missing",
      warnings
    };
  }
  if (canonicalSettings(input.initialSettings) !== canonicalSettings(input.finalSettings)) {
    warnings.push("Relevant source settings changed during measurement retrieval");
    return { status: "potentially_inconsistent", settingsComparison: "change", warnings };
  }
  if (input.sourceRemoved || input.serverDisconnected || (input.sourceChangeTimes?.length ?? 0) > 0) {
    return { status: "potentially_inconsistent", settingsComparison: "match", warnings };
  }
  return {
    status: "no_relevant_settings_change_detected",
    settingsComparison: "match",
    warnings
  };
}
