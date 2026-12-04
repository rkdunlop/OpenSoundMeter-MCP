# Phase 2 Summary

## Objective

Phase 2 implemented a read-only, tested, Windows-oriented Open Sound Meter protocol client. MCP server implementation remains out of scope.

## Completed

- UDP hello and notification parsing
- Independent server and source registries
- Four-byte little-endian TCP framing
- Qt uncompressed-size-prefix and zlib response decompression
- Fragmented TCP receive accumulation
- Zod validation schemas
- Strict `requestChanged`/`requestData` transport enforcement
- Explicit endpoint allowlist enforcement
- Source settings and measurement retrieval
- Frequency, phase, coherence, magnitude, and impulse normalization
- Unknown capture-time and conservative freshness handling
- Versioned local JSON snapshots with overwrite and traversal protection
- Loopback-only synthetic mock server
- Windows-compatible diagnostic CLI
- Research correction and network/API documentation

## Read-Only Safety

The implementation has no public native write or arbitrary command method. Production network code permits only:

- `requestChanged`
- `requestData`

Write names including `update`, `command`, `store`, `resetAverage`, `applyAutoGain`, and generator-related messages are rejected. Live TCP access requires explicit `liveMode: true` and an exact approved endpoint.

No live equipment was contacted. No setting was changed and no generator control was implemented.

## Acceptance Status

| Acceptance criterion | Status |
|---|---|
| Build, typecheck, lint, and tests execute | Satisfied |
| Core framing/compression tests | Satisfied offline |
| Read-only transport enforcement | Satisfied |
| Endpoint allowlist enforcement | Satisfied in code |
| Mock server isolation | Satisfied; loopback only |
| Snapshot safety | Satisfied |
| Raw value preservation | Satisfied in implementation |
| Measurement capture-time honesty | Satisfied |
| 90% protocol line coverage | Satisfied |
| 90% protocol branch coverage | Not satisfied across every required module |
| Comprehensive UDP/discovery tests | Not satisfied |
| Native Qt fixture validation | Not satisfied |
| Live approved read-only validation | Not satisfied; requires separate approval |
| Windows live-network validation | Not satisfied |
| MCP server implementation | Intentionally out of scope |
| UDP/source state machine | Implemented for verified hello/notification types; live validation pending |
| Snapshot initial/final settings consistency | Implemented and unit tested |
| Structured level parsing | Implemented and unit tested |
| TCP socket and endpoint safety spies | Implemented |

## Unresolved Research Questions

- Exact live FFT frequency resolution and mode mapping
- Actual row cadence and whether unchanged arrays are returned after inactivity
- Stored-source capture semantics
- Unit and validity semantics for `module`
- Units and valid ranges for `delay`, `estimated`, and `estimatedDelta`
- Gain and offset represent measurement calibration versus physical gain
- Microphone and SPL calibration semantics
- Frequency weighting and exact level calibration
- Live behavior for malformed, fragmented, or oversized responses
- Cross-version stability beyond pinned `v1.5.2`
- Native packet behavior under multiple network adapters

## Implementation Limitations

- UDP source notification parsing does not yet maintain a full notification state machine.
- Server expiration, source add/remove processing, conflicting endpoint handling, and compatibility metadata exist partially but need broader tests.
- Level notifications retain raw metadata but do not yet parse every weighting/time constant structurally.
- Snapshot consistency is not yet recomputed from settings hash or live change notifications.
- Snapshot writes can be manual but do not include settings-change detection during acquisition.
- TCP response handling is one response per socket and does not implement reconnection or concurrency pooling.
- Native compressed fixtures are not yet independently verified.
- No actual Windows live-network or multicast test has been performed.
- The mock server does not implement the full discovery notification matrix or all failure modes.
- Coverage for UDP/TCP registries and the public client remains incomplete.

## Readiness

Phase 2 implementation is ready for a separately approved Phase 3 live read-only validation. Phase 3 must begin with a physical safety gate and must not enable writes or generator operations.
