# Measurement Capabilities

## Classification

- **Verified supported**: data is sent or property is defined by source code.
- **Verified unsupported**: remote model or server explicitly does not expose it.
- **Partially supported**: local processing exists but remote transport is incomplete.
- **Unverified**: no authoritative source evidence.

## Capability matrix

| Capability | Classification | Representation / units | Evidence and limits |
|---|---|---|---|
| Active source enumeration | Verified supported | Hello `sources[]`, UUID and objectName | `src/remote/server.cpp:280-320`; source notifications add/remove |
| Source name and UUID | Verified supported | UUID plus common `name`, `color`, `active`, `sampleRate` properties | `src/abstract/source.h:31-42` |
| Frequency response magnitude | Verified supported | `ftdata[][2]` linear magnitude; `ftdata[][1]` module | Raw linear magnitude and module are sent; dB conversion exists locally as `magnitude()` |
| Transfer function magnitude | Partially supported | Linear magnitude only | The source pipeline computes magnitude; no endpoint identifies transfer-function convention |
| Phase response | Verified supported | `ftdata[][3]`, radians | Real and imaginary phase complex, but only argument is serialized |
| Coherence | Verified supported | `ftdata[][4]`, numeric | No validity flag or explicit range enforcement in server |
| Impulse response | Verified supported | `[time ms, real value]` | Frequency-domain deconvolution populates time domain; no complex imaginary value |
| Measurement delay | Verified supported | `delay` Qt property | Exposed for measurement settings; units/range are not documented in source |
| Estimated delay | Verified supported | `estimated`, `estimatedDelta` properties | Validity and units require local source verification |
| Group delay | Unverified | None explicitly serialized | Local plot classes exist, but no remote server field was found |
| Real-time level/Level meter | Verified supported multicast | `levels.data` keyed `A/B/C/Z` and `Fast/Slow`, dB from local meter | `src/abstract/source.cpp:82-104`; `src/source/measurement.cpp:196-205` |
| SPL peak/RMS | Verified unsupported for structured peak/minimum | Companion exposes only local Fast/Slow level values and track peak/minimum itself | OSM source returns dB level; no remote peak or RMS array |
| Peak and RMS levels | Partially supported | Peak exists for frequency-domain FT data internally; server comments out fields | `src/remote/server.cpp:269-275`; `src/abstract/data.h:28-38` |
| Frequency weighting | Verified supported for meters | A, B, C, Z | K enum exists internally but is excluded from available curves |
| Time weighting | Verified supported for meters | Fast, Slow | `src/math/meter.h:17-31`; `src/abstract/source.cpp:82-104` |
| FFT size | Verified supported property | Mode values 10-16 and LTW | FFT 10 means 2^10 samples in source map; LTW uses 2^12 for time domain |
| Sample rate | Verified supported | `sampleRate` common property | Default 48000; derived from audio stream; no explicit remote range |
| Averaging | Verified supported | `average`, `averageType`, `filtersFrequency` | Off/LPF/FIFO enum in metameasurement |
| Smoothing | Verified supported | LPF averaging/filter frequency properties | No explicit smoothing units in remote response |
| Window | Verified supported | `window` integer/enum | Available window types from local window model |
| Microphone calibration | Verified supported for stored JSON | `calibrationLoaded`, `calibration` and calibration file | Calibration access is source properties/local file load |
| SPL calibration gain/offset | Verified supported | Measurement `gain`, `offset` | Getter/setter convert dB to linear internally |
| Reference channel | Verified supported | `referenceChanel` | Integer channel index |
| Measurement channel | Verified supported | `dataChanel` | Integer channel index |
| Stored measurements | Verified supported | `Stored` sources and `notes/polarity/inverse/ignoreCoherence/gain/delay` | Added to source tree; includes stored data |
| Capture/store | Verified supported command | `store` command | Calls native `storeItem(source)` |
| Measurement export | Verified unsupported remotely | Native `Stored::save*` methods exist locally | Not exposed in remote command/property dispatch |
| Timestamps | Verified unsupported in source data | None | Hello has a string `time`, but sourceData has no timestamp/sequence |

## Frequency-domain units and row structure

The server sends:

```text
[frequency Hz, module, linear magnitude, phase radians, coherence]
```

`magnitudeRaw()` is the linear magnitude. `magnitude()` would return `20*log10(linear magnitude)`, but only `magnitudeRaw` is sent in field 2. Field 1 is `module()`, and field 3 is the argument of the complex phase.

Evidence: `src/remote/server.cpp:269-275`; `src/abstract/data.cpp:38-66`.

## Time-domain units

Rows are `[time in milliseconds, real impulse value]`. The source's `TimeData.time` comment and getter explicitly indicate milliseconds. The response does not send complex imaginary data; `impulseValue()` sends only `.real`.

Evidence: `src/abstract/data.h:45-48`; `src/abstract/data.cpp:78-91`; `src/remote/server.cpp:285-296`.

## Update and freshness behavior

- The server emits `readyRead` and `levels` on source updates.
- The client is polled every 250 ms and only makes one request at a time.
- A source state is updated to `UPDATED`, then reset to `WAIT` after 1 second.
- `sourceData` response has no capture timestamp.
- A 10-second TCP timeout produces an error state.
- The official UI and remote client can compare against the source state, but MCP must infer freshness from local receive time and maintain its own sequence/cache.

Evidence: `src/remote/remoteclient.h:36-64`; `src/remote/remoteclient.cpp:96-122,252-270`; `src/remote/item.cpp:127-180`.

## Missing data behavior

The remote item initializes missing array rows with zero or resizes arrays to match the response. It does not carry JSON `null`, NaN, validity, or per-bin missing-data metadata.

- Frequency/time values are optional only by row length; the parser reads indices when present.
- Phase is constructed with magnitude zero and argument value.
- Out-of-range indices return 0 in `Data` getters.

Evidence: `src/remote/item.cpp:113-150`; `src/abstract/data.cpp:38-91`.
