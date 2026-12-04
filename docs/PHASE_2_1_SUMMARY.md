# Phase 2.1 Recovery Summary

## Result

The targeted recovery is complete against the existing Phase 2 implementation and the pinned Open Sound Meter
v1.5.2 protocol reference. It does not rewrite completed components or begin Phase 3.

## Recovered Behavior

- **TCP framing:** accepts one response frame, rejects multiple frames and trailing bytes received before peer
  termination, and waits for the native server's normal connection end. The existing request timeout bounds
  that wait. Bytes arriving only after the client has completed and closed the connection cannot be detected.
- **Source lifecycle:** native `added` fields create provisional records; subsequent hello inventories reconcile
  metadata. Removal, duplicate additions, reappearance, per-server inventories, and conflicting origins are
  handled without automatically contacting a newly advertised endpoint.
- **Server lifecycle:** discovery evaluates a configurable expiration threshold, retains expired server records,
  hides their sources while disconnected, and restores availability after a valid hello. Timers and notification
  listeners are cleaned up when discovery stops; the timer is unreferenced.
- **Snapshot consistency:** public-client tests exercise changed notifications during acquisition, notifications
  outside acquisition, unrelated sources and servers, removal, disconnection, and matching initial/final
  settings. A matching comparison does not imply atomic acquisition.
- **Protocol safety:** endpoint allowlisting, read-only message enforcement, mock isolation, compressed and
  decompressed payload limits, and local snapshot protections remain in effect.

## Final Validation

Validation ran on Windows with Node.js v24.22.3 and npm 11.19.1. All network tests used injected transports or
loopback mock resources; no live OSM instance or audio equipment was contacted.

| Check | Result |
|---|---|
| Build | Passed |
| Typecheck | Passed |
| Lint | Passed |
| Unit/integration tests | 16 files; 67 passed, 0 failed, 0 skipped |
| Statement coverage | 85.07% |
| Branch coverage | 84.44% |
| Function coverage | 90.66% |
| Line coverage | 85.07% |
| Framing | 100% statements/lines; 94.44% branches |
| Qt compression | 100% statements/lines; 92.30% branches |
| Normalization | 100% statements/lines; 92.85% branches |
| Read-only enforcement | 100% statements, branches, functions, and lines |
| CLI help | Passed |

Aggregate coverage includes all production source modules and is not a 90% target. The specifically required
framing, Qt compression, normalization, and read-only modules all exceed 90% for both lines and branches.

## Limitations and Deferred Work

- No live multicast, live TCP, native fixture from an independent Qt build, Windows adapter behavior, or
  equipment validation was performed.
- The native protocol has no authentication or encryption; a server UUID is not authentication.
- A notification or matching settings comparison cannot prove measurement capture time or snapshot atomicity.
- Trailing bytes cannot be detected if they arrive only after TCP completion and client closure.
- Native write capabilities, generator control, MCP server implementation, X32 integration, and Phase 3 remain
  out of scope.

See [TEST_REPORT.md](./TEST_REPORT.md) for command-level results and
[LIVE_VALIDATION_CHECKLIST.md](./LIVE_VALIDATION_CHECKLIST.md) for separately approved future validation.
