# Measurement Schema

## Frequency-domain row

Native `ftdata` rows are preserved as:

```text
[frequencyHz, module, magnitudeRaw, phaseRadians, coherence]
```

Normalized frequency bins include:

- `frequencyHz`
- `rawModule`
- `linearMagnitude`
- `magnitudeDb = 20 * log10(linearMagnitude)` when positive
- `phaseRadians`
- `phaseDegrees = radians * 180 / pi`
- `coherence`
- per-bin validity and warnings

Invalid, negative, zero, missing, and non-finite magnitude values are retained or flagged. The client never silently clamps or interpolates.

## Time-domain row

Native `timeData` rows are:

```text
[impulseTimeMs, rawImpulseAmplitude]
```

Amplitude is not assumed calibrated.

## Levels

Level notifications retain the raw reported object. Weighting and Fast/Slow time constants are recorded when verifiable. Calibration is `"unknown"` unless independently established. Values are not labeled dB SPL.

## Freshness

The native `sourceData` response has no capture timestamp or sequence number. Local discovery, notification, request, and response timestamps are separate. The snapshot `captureTime` is always `null` and `captureTimeKnown` is `false`.

Classifications include recent network activity, stale activity, unknown, invalid, stored measurement, and disconnected. These do not prove acoustic validity.
Server expiration is driven by hello receipt time. A disconnected server's source records are retained
internally but are not returned as currently available sources; a valid hello restores availability.

## Snapshot

Each JSON snapshot uses schema version `"1"` and a UUID. It preserves raw settings and arrays, normalized representations, acquisition timestamps, freshness, calibration status, validation warnings, consistency status, and software version.

Snapshots are non-atomic. Initial settings are retrieved, measurement data is retrieved, then final settings
are retrieved. Relevant settings include identity, active state, sample rate, FFT mode, channels, averaging,
window, delay, polarity, gain, offset, calibration metadata, estimated delay, and estimated delta.

Consistency classifications are `no_relevant_settings_change_detected`, `potentially_inconsistent`, `unknown`,
and `incomplete`. Changed notifications for the measured source, source removal, server disconnection, and
initial/final settings differences are included in classification. A matching settings comparison means only
that no relevant settings difference was detected; it does not prove atomicity or capture-time knowledge.
