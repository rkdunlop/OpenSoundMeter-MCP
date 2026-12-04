# Phase 2 Summary

## Scope

Phase 2 implements an offline-first, read-only Open Sound Meter v1.5.2 protocol client. It does not implement
the MCP server, an X32 integration, native write operations, or live validation.

## Implemented

- Passive UDP hello and notification parsing
- Server and per-server source registries
- Automatic server expiration, retained diagnostic records, and hello-based recovery
- Four-byte little-endian TCP framing and Qt size-prefix/zlib decompression
- Read-only `requestChanged` and `requestData` transport enforcement
- Exact IP/TCP-port allowlisting and live-mode gating
- Source settings, measurement normalization, freshness metadata, and snapshots
- Initial/final settings comparison and notification-aware snapshot consistency
- Local snapshot storage safeguards, loopback mock transport, and diagnostic CLI

## Safety Boundaries

- Live access is disabled unless explicitly enabled and the exact endpoint is allowlisted.
- Newly added sources are provisional and do not trigger automatic TCP requests.
- No write, generator, or arbitrary native command capability is exposed.
- The mock server and mock-network tests use loopback only.
- UDP receipt time is not measurement capture time; a matching settings comparison does not prove atomicity.
- The native protocol provides no authentication or encryption.
- Live OSM and audio-equipment validation requires separate approval and is not included in automated tests.

See [PHASE_2_1_SUMMARY.md](./PHASE_2_1_SUMMARY.md), [TEST_REPORT.md](./TEST_REPORT.md), and
[LIVE_VALIDATION_CHECKLIST.md](./LIVE_VALIDATION_CHECKLIST.md) for recovery status, measured validation, and
deferred live checks.
