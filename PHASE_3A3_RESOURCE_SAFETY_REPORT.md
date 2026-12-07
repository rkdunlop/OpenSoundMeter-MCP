# Phase 3A.3 Independent Resource Safety Report

## Decision

**NO-GO** for future live validation or live TCP operations.

The implementation provides useful fail-closed response handling in offline testing, but the required OS-level process
containment has not been established. A future live run therefore lacks a hard process limit and cannot satisfy the
Phase 3A.3 safety gate.

GO for no-live-only mock TCP testing and further source-level review.

## Scope and restrictions

The audit reviewed commit `657d679` (`Harden Phase 3A.2 resource processing`) and the subsequent worktree. No live
OSM connection, UDP discovery, or equipment communication was performed. Validation used synthetic data and loopback
mock TCP servers only.

## Critical findings

### P3A3-C1 - Windows process containment is not implemented

- `src/validation/process-supervisor.ts:9-15` always throws: "Windows Job Object supervision is not established..."
- The hard 512 MiB committed-memory and 30-second native validation budgets in
  `docs/BOUNDED_NATIVE_VALIDATION_PROCEDURE.md` are therefore not enforceable.
- Node heap flags and application timers are monitoring/containment aids, not OS-enforced hard process limits.

Impact: unexpected allocation or process hangs may exceed safe resources before application-level checks activate.

## High findings

### P3A3-H1 - Outbound request payload size is not centralized or bounded

- `src/transport/tcp-client.ts:52-53` JSON-serializes and copies the caller payload with no size policy.
- `src/protocol/framing.ts:8-11` uses a signed 32-bit outer frame length. `encodeFrame` does not reject payloads that
  exceed 2 GiB - 1 or a smaller central policy.
- `qtCompress` has no size limit and `writeUInt32BE` silently wraps declarations above 4 GiB.

These are public APIs and can bypass the central response limits. Normal Phase 3A.2 read-only payload construction
uses small objects, but a caller can pass an unbounded object.

### P3A3-H2 - Snapshot serialization occurs before the snapshot size check

- `src/storage/snapshot-store.ts:18-26` calls `JSON.stringify(snapshot, null, 2)` before checking
  `RESOURCE_POLICY.snapshotBytes`.
- A large in-memory snapshot can therefore allocate a large string before the policy rejects it.

This is fail-closed after allocation but not fail-fast.

## Medium findings

### P3A3-M1 - Direct decompression defaults bypass central request policies

- `qtDecompress` defaults to 16 MiB in `src/protocol/compression.ts:10-12`, while the centralized policy is 1 MiB or
  10 MiB depending on request type.
- Production `TcpClient` callers pass the centralized limits; no other production caller was found.
- The exported helper can still be used directly and would accept 16 MiB, so policy consistency is weaker than a
  central-enforcement boundary.

### P3A3-M2 - Snapshot load limit has a stat/read race

- `SnapshotStore.load` in `src/storage/snapshot-store.ts:38-45` checks `stat().size`, then calls `readFile`.
- A file that grows after the stat call can be read beyond the 16 MiB limit.

### P3A3-M3 - Fixture quota is process-local and not concurrency-safe

- `FixtureRecorder.record` increments `recordedBytes` only after an asynchronous write.
- Concurrent calls can both pass the quota before either increments it.
- Restarting or constructing a recorder does not scan existing fixture storage, so existing on-disk usage is excluded.

## Low findings

### P3A3-L1 - Coverage gaps remain

Coverage is 81.16% overall. The following safety-critical areas are uncovered or weakly covered:

- `FixtureRecorder`: 0% coverage.
- `SnapshotStore` oversize/load branches: uncovered lines 20-23 and 38-45.
- `ProcessSupervisor`: 0% implementation coverage.
- `TcpClient` branches at lines 35, 139, 148-149 need additional direct coverage.

This is branch coverage visibility rather than an observed bypass.

## Code and policy audit

### Payload limits

- Compressed response payload: 1 MiB for `requestChanged`, 10 MiB for `requestData`.
- Decompressed response payload: matching 1 MiB/10 MiB limits.
- `qtDecompress` enforces both arguments and uses Node `inflateSync` with `maxOutputLength`.
- The Qt declared output size is checked before decompression and actual length is checked after decompression.
- `qtCompress` is outbound-only and has no policy.

### Framing

- Outer frame length is signed 32-bit little-endian.
- `FrameAccumulator` rejects negative and excessive declarations before allocation.
- Cumulative receive checking is bounded at `4 + maxPayloadBytes`.
- Payload allocation is only after header validation.
- Fragmented headers/payloads and exact frame boundaries are handled.
- Completed frames reject additional bytes in the same or subsequent chunks.

### Timeout and cancellation

- Full request timeout defaults to 10 seconds.
- AbortSignal cancellation rejects and destroys the socket.
- Connection timeout is set on the socket and also produces a timeout rejection.
- Timeout cleanup clears timers, removes abort listeners, destroys the socket, and releases the in-flight slot.
- No automatic retries are configured by policy.

### Concurrency

- `TcpClient` defaults to one in-flight request and rejects additional calls before socket creation.
- `inFlight` is released on approval, cancellation, timeout, socket, end, and catch paths.

### Row, snapshot, and fixture limits

- Frequency data is limited to 32,768 rows.
- Impulse data is limited to 65,536 rows.
- Serialized snapshots are limited to 16 MiB.
- Snapshot loads check 16 MiB before reading.
- Fixture storage has a 16 MiB aggregate quota in the in-memory recorder.

### Entry-point consistency

Production response paths converge on `TcpClient.request -> FrameAccumulator -> qtDecompress -> RESOURCE_POLICY`.
Snapshot and fixture storage independently reference `RESOURCE_POLICY`. The public direct helpers and caller-supplied
outbound payload do not share a complete common guard.

No UDP or live entry point is used during the offline audit.

## Lifecycle observations

- Socket destruction is attempted on every settled request path.
- `close` and `end` listeners are settled with guards.
- Fixture and snapshot file handles use `finally` close behavior.
- Snapshot writes use exclusive creation and sync.
- Snapshot and fixture temp resources were cleaned during offline tests.

## Artifacts and evidence

- Commit diff: `657d679`
- Existing unit/integration suite: 72/72 passed.
- Offline benchmark runner:
  `C:\Users\kyle\.copilot\session-state\6bf77515-7f98-4544-aeb6-1344dba5d960\files\phase3a3-offline-benchmark.mjs`
- Offline storage runner:
  `C:\Users\kyle\.copilot\session-state\6bf77515-7f98-4544-aeb6-1344dba5d960\files\phase3a3-storage-benchmark.mjs`
