# Phase 3A.3 Live Validation Readiness

## Decision

**NO-GO**

No live OSM request is authorized by this report or the audit. This report also blocks the future controlled TCP-only
live validation until explicitly approved prerequisites are completed.

## Offline readiness

The following offline safeguards are verified:

- 1 MiB `requestChanged` and 10 MiB `requestData` response limits.
- `inflateSync` `maxOutputLength`.
- Qt declared and actual output-size checks.
- Outer frame length validation.
- Fragmented and truncated frame handling.
- Trailing and multiple-frame rejection.
- One in-flight request default.
- 10-second request timeout/cancellation behavior.
- 32,768 frequency and 65,536 impulse row limits.
- 16 MiB snapshot and fixture limits.
- Mock TCP loopback processing.
- 10 repeated sequential mock requests.
- Cleanup of temporary benchmark resources.

## Outstanding prerequisites

1. Implement and independently verify Windows process containment.
2. Establish a hard memory limit appropriate for Windows committed memory, preferably through a Job Object.
3. Establish an external 30-second execution deadline.
4. Verify process-tree termination and cleanup after timeout, crash, and memory-limit termination.
5. Fix or explicitly accept the outbound request payload limit gap.
6. Add direct concurrent in-flight integration coverage.
7. Add snapshot oversize/load and fixture recorder safety tests.
8. Resolve or explicitly risk-accept direct `qtDecompress` policy defaults.
9. Re-run the complete offline suite under a documented supervisor.
10. Obtain fresh explicit operator approval for the settings-only TCP-only live request.

## Recommended live posture

Before any future live attempt:

- Run in a dedicated supervised child process.
- Permit exactly one approved endpoint and exactly one read-only settings request.
- Do not start UDP discovery.
- Do not permit retries.
- Do not permit measurement retrieval in the first approved live validation.
- Stop on timeout, memory kill, malformed frame, trailing data, UUID mismatch, message mismatch, or cleanup failure.

## Reproduction and stop conditions

Reproduction is limited to loopback and synthetic inputs described in `PHASE_3A3_OFFLINE_TEST_RESULTS.md`.

Stop conditions:

- Any live network communication.
- Any UDP discovery.
- Any equipment communication outside the approved loopback mock.
- Any unbounded payload or test input.
- Any process-supervisor fallback or failure.
- Any cleanup failure or unknown descendant process.
