# Phase 3A.2 Resource Safety Recovery Report

## Status

Offline implementation and validation in progress. Historical incident evidence is preserved in
`PHASE_3A_TCP_INCIDENT_REPORT.md`. The incident root cause is not established.

## Implemented safeguards

- `qtDecompress` performs one bounded `inflateSync` pass, validates the Qt prefix, compressed/decompressed limits,
  declared and actual output sizes, and rejects malformed or trailing zlib data.
- `FrameAccumulator` copies only a four-byte header and a preallocated payload, validates the signed length before
  allocation, enforces cumulative received-byte limits, and rejects trailing or multiple frames.
- Central request-specific payload, row, snapshot, fixture, concurrency, and retry policy is in
  `src/protocol/resource-policy.ts`.
- `SnapshotStore` rejects oversized serialized snapshots and pre-checks snapshot load size.
- `TcpClient` enforces one in-flight request by default and supports an explicit, optional fixture recorder.
- `OsmClient` has a TCP-only construction mode that does not start UDP discovery.

## Unresolved

Windows Job Object supervision is not established. The process supervisor deliberately fails closed. No live
validation runner is therefore ready. Separate operator approval remains required for a settings-only live request.
