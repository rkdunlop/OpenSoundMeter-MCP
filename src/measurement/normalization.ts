import { RESOURCE_POLICY } from "../protocol/resource-policy.js";

export type Validity = "valid" | "invalid" | "unknown";

export interface FrequencyBin {
  index: number;
  raw: unknown[];
  frequencyHz: number | null;
  rawModule: number | null;
  linearMagnitude: number | null;
  magnitudeDb: number | null;
  phaseRadians: number | null;
  phaseDegrees: number | null;
  coherence: number | null;
  validity: Validity;
  warnings: string[];
}

export interface ImpulseSample {
  index: number;
  raw: unknown[];
  timeMs: number | null;
  rawAmplitude: number | null;
  validity: Validity;
  warnings: string[];
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function linearMagnitudeToDb(value: number): number | null {
  if (!Number.isFinite(value) || value <= 0) return null;
  return 20 * Math.log10(value);
}

export function radiansToDegrees(value: number): number {
  return value * 180 / Math.PI;
}

export function normalizeFrequencyData(rows: unknown[] | undefined): FrequencyBin[] {
  if (!Array.isArray(rows)) return [];
  if (rows.length > RESOURCE_POLICY.measurement.frequencyRows) {
    throw new RangeError(
      `Frequency row count ${rows.length} exceeds limit ${RESOURCE_POLICY.measurement.frequencyRows}`
    );
  }
  const bins: FrequencyBin[] = [];
  let previousFrequency: number | null = null;
  for (let index = 0; index < rows.length; index++) {
    const row = rows[index];
    if (!Array.isArray(row)) {
      bins.push({ index, raw: [], frequencyHz: null, rawModule: null, linearMagnitude: null,
        magnitudeDb: null, phaseRadians: null, phaseDegrees: null, coherence: null,
        validity: "invalid", warnings: ["Malformed frequency row"] });
      continue;
    }
    const rawFrequency = finiteNumber(row[0]);
    const rawModule = finiteNumber(row[1]);
    const rawMagnitude = finiteNumber(row[2]);
    const phase = finiteNumber(row[3]);
    const coherence = finiteNumber(row[4]);
    const warnings: string[] = [];
    if (row.length < 5) warnings.push("Unexpected frequency row length");
    if (rawFrequency === null || rawFrequency < 0) warnings.push("Invalid frequency");
    if (rawMagnitude === null) warnings.push("Invalid or missing linear magnitude");
    if (rawMagnitude !== null && rawMagnitude <= 0) warnings.push("Non-positive linear magnitude");
    if (phase === null) warnings.push("Invalid or missing phase");
    if (coherence === null) warnings.push("Missing coherence");
    else if (coherence < 0 || coherence > 1) warnings.push("Coherence outside 0 to 1");
    if (rawFrequency !== null && previousFrequency !== null && rawFrequency < previousFrequency) {
      warnings.push("Non-monotonic frequency array");
    }
    if (rawFrequency !== null) previousFrequency = rawFrequency;
    const magnitudeDb = rawMagnitude === null ? null : linearMagnitudeToDb(rawMagnitude);
    bins.push({
      index, raw: row, frequencyHz: rawFrequency, rawModule, linearMagnitude: rawMagnitude,
      magnitudeDb, phaseRadians: phase, phaseDegrees: phase === null ? null : radiansToDegrees(phase),
      coherence, validity: warnings.length ? "invalid" : "valid", warnings
    });
  }
  return bins;
}

export function normalizeImpulseData(rows: unknown[] | undefined): ImpulseSample[] {
  if (!Array.isArray(rows)) return [];
  if (rows.length > RESOURCE_POLICY.measurement.impulseRows) {
    throw new RangeError(
      `Impulse row count ${rows.length} exceeds limit ${RESOURCE_POLICY.measurement.impulseRows}`
    );
  }
  return rows.map((row, index) => {
    if (!Array.isArray(row)) {
      return { index, raw: [], timeMs: null, rawAmplitude: null, validity: "invalid",
        warnings: ["Malformed impulse row"] } satisfies ImpulseSample;
    }
    const timeMs = finiteNumber(row[0]);
    const rawAmplitude = finiteNumber(row[1]);
    const warnings: string[] = [];
    if (row.length < 2) warnings.push("Unexpected impulse row length");
    if (timeMs === null) warnings.push("Invalid impulse time");
    if (rawAmplitude === null) warnings.push("Invalid impulse amplitude");
    return { index, raw: row, timeMs, rawAmplitude,
      validity: warnings.length ? "invalid" : "valid", warnings };
  });
}
