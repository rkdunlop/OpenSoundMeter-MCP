export type Weighting = "A" | "B" | "C" | "Z";
export type TimeWeighting = "Fast" | "Slow";

export interface ParsedLevel {
  weighting: Weighting;
  timeWeighting: TimeWeighting;
  rawValue: unknown;
  numericValue: number | null;
  valid: boolean;
  warning?: string;
}

export interface ParsedLevelNotification {
  sourceUuid: string | null;
  serverUuid: string | null;
  localReceiptTimestamp: string;
  nativeData: unknown;
  calibrationStatus: "unknown";
  levels: ParsedLevel[];
  unexpectedKeys: string[];
  warnings: string[];
  stale: boolean;
}

const weightings = new Set(["A", "B", "C", "Z"]);
const timeWeightings = new Set(["Fast", "Slow"]);

export function parseLevelNotification(input: {
  data: unknown;
  sourceUuid?: string;
  serverUuid?: string;
  localReceiptTimestamp: string;
  notificationTimestamp?: string;
  now?: string;
  staleThresholdMs?: number;
}): ParsedLevelNotification {
  const warnings: string[] = [];
  const levels: ParsedLevel[] = [];
  const unexpectedKeys: string[] = [];
  if (!input.data || typeof input.data !== "object" || Array.isArray(input.data)) {
    warnings.push("Missing or malformed level data");
  } else {
    for (const [weighting, rawCurve] of Object.entries(input.data as Record<string, unknown>)) {
      if (!weightings.has(weighting)) {
        unexpectedKeys.push(weighting);
        continue;
      }
      if (!rawCurve || typeof rawCurve !== "object" || Array.isArray(rawCurve)) {
        warnings.push(`Missing or malformed ${weighting} time-weighting curve`);
        continue;
      }
      for (const [timeWeighting, rawValue] of Object.entries(rawCurve as Record<string, unknown>)) {
        if (!timeWeightings.has(timeWeighting)) {
          unexpectedKeys.push(`${weighting}.${timeWeighting}`);
          continue;
        }
        const numericValue = typeof rawValue === "number" && Number.isFinite(rawValue) ? rawValue : null;
        const warning = numericValue === null ? "Invalid numeric level value" : undefined;
        if (warning) warnings.push(`${weighting}.${timeWeighting}: ${warning}`);
        levels.push({
          weighting: weighting as Weighting,
          timeWeighting: timeWeighting as TimeWeighting,
          rawValue,
          numericValue,
          valid: numericValue !== null,
          warning
        });
      }
    }
  }
  const staleSourceTime = input.notificationTimestamp ?? input.localReceiptTimestamp;
  const now = Date.parse(input.now ?? new Date().toISOString());
  const received = Date.parse(staleSourceTime);
  const stale = Number.isFinite(now) && Number.isFinite(received)
    ? now - received > (input.staleThresholdMs ?? 5000)
    : true;
  if (stale) warnings.push("Level notification is stale");
  return {
    sourceUuid: input.sourceUuid ?? null,
    serverUuid: input.serverUuid ?? null,
    localReceiptTimestamp: input.localReceiptTimestamp,
    nativeData: input.data,
    calibrationStatus: "unknown",
    levels,
    unexpectedKeys,
    warnings,
    stale
  };
}
