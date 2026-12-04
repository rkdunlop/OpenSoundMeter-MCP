# Phase 3A Native Read-Only Validation Report

## Status

**Blocked during live response processing.** The authorized TCP validation was attempted against the
identified OSM endpoint using only the existing read-only snapshot flow. The Node.js process reached
approximately 14.5 GB resident memory during response processing and was stopped. No retry was made.

No snapshot or native response fixture was written. The approved output directory
(`C:\Users\ProPres\workspace\OpenSoundMeter-MCP\artifacts\phase3a`) was empty after the process stopped.
The exact last completed request and the raw bytes held in the terminated process cannot be recovered.

## Authorization and Scope

The operator reconfirmed presence, independent physical shutdown availability, signal generator off, and
remote generator control disabled. The operator authorized TCP access only to `192.168.2.68:49007`, for
source `{f8c854f5-1a16-42dd-8ab1-8f33b5c2b84c}`, and only for `requestChanged` and `requestData`.
The one-run capture harness was guarded to that endpoint, source, and request set. It did not start a UDP
listener or authorize another endpoint or request type.

No generator activation, test signal, OSM setting change, X32 communication, amplifier/DSP change, scan, or
failure injection was performed. The process was terminated after the resource anomaly; subsequent checks
found no TCP connection to port 49007 and no output files.

## Previously Completed Passive UDP Discovery

The receive-only listener joined `239.255.42.42:49007` on Ethernet (`192.168.2.68`) for 15 seconds and
filtered to sender `192.168.2.68`.

| Observation | Result |
|---|---|
| Server UUID | `{70f4029b-1083-4911-ac80-a9ff73afec95}` |
| Hostname | `PROPRESENTER` |
| Advertised version | `v1.5.2` |
| Sender IPv4 | `192.168.2.68` |
| Advertised TCP port | `49007` |
| Hello count and cadence | 15 hellos; average 999.9 ms apart (993–1005 ms) |
| Measurement source | `Measurement`, UUID `{f8c854f5-1a16-42dd-8ab1-8f33b5c2b84c}` |
| Advertised generator status | `disable` |
| Unexpected UDP observations | None observed |

This discovery is not evidence that a later measurement response is fresh or acoustically valid.

## TCP Validation

The validation did not complete. Because no response capture was persisted, the following live facts remain
**unverified**:

- TCP establishment and request/receipt timestamps
- Outer four-byte little-endian frame length
- Qt uncompressed-size prefix and zlib decompression
- Declared versus actual decompressed size
- JSON response structure and response source identity
- Normal peer termination and absence of trailing data
- Any native settings or measurement values

The existing client would have performed its `requestChanged`, `requestData`, `requestChanged` snapshot
sequence. The process stopped before a successful snapshot result; the exact last completed request cannot
be established from persisted evidence.

## Settings and Measurement Results

No settings response or measurement response was persisted. Consequently, response type, source properties,
channels, active state, sample rate, FFT mode, averaging, window, delay, estimated values, polarity, gain,
offset, and calibration properties are **not observed**. Their exact native names and values cannot be
reported, and missing versus unresolved properties cannot be distinguished.

Frequency/time row counts, field values, ranges, normalization, phase, coherence, impulse response, invalid
values, and freshness classification are also **not observed**. No acoustic validity, calibrated SPL, or
capture time is claimed.

## Snapshot and Operator Comparison

- Initial/final settings comparison: not completed.
- Snapshot consistency classification: unavailable.
- Local snapshot: not created.
- Raw and normalized response preservation: unavailable.
- Capture time: unknown.
- Calibration status: unknown.
- GUI comparison: not performed because no settings response was available.

Phase 3A stops here. No further live request is authorized by this report. Phase 3B remains unstarted.
