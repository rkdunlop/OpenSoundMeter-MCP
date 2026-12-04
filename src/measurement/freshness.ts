export type FreshnessClassification =
  | "recent_activity" | "stale" | "unknown" | "invalid"
  | "stored_measurement" | "disconnected";

export interface FreshnessInput {
  now?: string;
  serverLastSeen?: string;
  sourceLastNotification?: string;
  sourceLastReadyRead?: string;
  captureTimeUnknown: true;
  active?: boolean;
  stored?: boolean;
  settingsChangedDuringSnapshot?: boolean;
  disconnected?: boolean;
  staleThresholdMs?: number;
}

export function classifyFreshness(input: FreshnessInput): {
  classification: FreshnessClassification;
  captureTime: null;
  captureTimeKnown: false;
  warnings: string[];
} {
  const warnings: string[] = ["Actual measurement capture time is unknown"];
  if (input.disconnected) return { classification: "disconnected", captureTime: null, captureTimeKnown: false,
    warnings: [...warnings, "Server is disconnected"] };
  if (input.active === false) warnings.push("Source is inactive");
  if (input.settingsChangedDuringSnapshot) warnings.push("Source settings changed during snapshot acquisition");
  if (input.stored) return { classification: "stored_measurement", captureTime: null,
    captureTimeKnown: false, warnings };
  if (input.active === false) return { classification: "invalid", captureTime: null,
    captureTimeKnown: false, warnings };

  const now = Date.parse(input.now ?? new Date().toISOString());
  const recent = [input.serverLastSeen, input.sourceLastNotification, input.sourceLastReadyRead]
    .filter((value): value is string => Boolean(value))
    .map(Date.parse)
    .filter((value) => Number.isFinite(value));
  if (recent.length === 0) return { classification: "unknown", captureTime: null,
    captureTimeKnown: false, warnings };
  const threshold = input.staleThresholdMs ?? 5_000;
  const latest = Math.max(...recent);
  if (now - latest <= threshold) return { classification: "recent_activity", captureTime: null,
    captureTimeKnown: false, warnings };
  return { classification: "stale", captureTime: null, captureTimeKnown: false,
    warnings: [...warnings, "Latest source or server activity is stale"] };
}
