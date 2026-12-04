# Phase 2.1 Recovery and Final Acceptance Report

## Scope and Baseline

This report records the targeted recovery against the existing Phase 2 implementation and the recovery
acceptance requirements. The verified starting point was clean `main` at `0a0c5fb`. No upstream OSM files were
modified. No history was rewritten or pushed.

The audit baseline was 15 test files and 41 passing tests, with 76.65% statement/line, 78.76% branch, and
81.42% function coverage. It identified the TCP trailing-frame defect, missing source-add state transitions,
manual-only server expiration, and missing public-client notification-to-snapshot tests.

## Acceptance Matrix

| Requirement | Status | Evidence |
|---|---|---|
| Detect multiple complete TCP response frames in one chunk | **COMPLETE** | `src/transport/tcp-client.ts`; `tests/integration/tcp-safety.test.ts` |
| Reject partial or unexpected trailing bytes and later pre-close data | **COMPLETE** | TCP safety tests cover partial header/payload, arbitrary trailing bytes, and later chunks |
| Handle one fragmented response and normal native termination without indefinite wait | **COMPLETE** | TCP client waits for peer end; request timeout bounds the wait; tests cover both |
| Source addition, duplicate/removal/reappearance, and hello reconciliation | **COMPLETE** | `src/client/osm-client.ts`; public-client recovery tests |
| Preserve per-server inventories and prevent notification endpoint redirection | **COMPLETE** | Composite source identity and origin checks; public-client tests |
| Automatic configurable server expiration and recovery | **COMPLETE** | Discovery lifecycle timer, deterministic clock, retained records, hidden disconnected sources, cleanup tests |
| Notification-to-snapshot consistency integration | **COMPLETE** | Public-client tests cover changes during/outside acquisition, unrelated sources/servers, removal, disconnection, and matching settings |
| Read-only and exact endpoint enforcement | **COMPLETE** | TCP safety tests verify request rejection and the exact IP/port matrix before socket creation |
| Mock network isolation | **COMPLETE** | Injected datagram paths and loopback mock transport; no production subnet used |
| Required focused line and branch coverage thresholds | **COMPLETE** | Framing, Qt compression, normalization, and read-only modules each exceed 90% |
| Node.js LTS build and test compatibility | **COMPLETE** | Full validation on Node.js v24.22.3 under Windows |
| Updated live-validation checklist and Phase 2 documentation | **COMPLETE** | README, API/schema docs, phase summaries, test report, and live checklist reconciled |
| Independent native Qt fixture and live equipment validation | **BLOCKED / DEFERRED** | Offline-only scope; no independent fixture or live authorization was available or requested |

## Implementation Notes

### TCP response completion

The pinned v1.5.2 source sends the response and disconnects the socket. The client therefore waits for peer
termination after one complete frame, with its configured request timeout as a hard bound. A second frame,
partial trailing frame, or other bytes observed before termination is rejected. Data that could arrive only
after the connection has completed and the client has closed it is not detectable; no stronger guarantee is
claimed.

### Source state

The native `added` notification supplies the source UUID, object name, and optional group data. The client
records these as provisional metadata and reconciles the record against the next hello inventory. It does not
automatically connect to an endpoint because of a notification. Source keys include both server and source
UUIDs.

### Expiration and snapshots

Expiration is evaluated every second while discovery is running; the threshold is configurable and defaults to
five seconds. Expiration retains server records, hides their sources from current availability, and is reversed
by a valid hello. Timers are unreferenced and cleared on shutdown.

Snapshots compare initial and final relevant settings and track source changes, removals, and server
disconnection. A matching settings comparison is not proof of atomicity or capture time; the protocol does not
provide a measurement capture timestamp.

## Validation Results

All six requested commands passed on Node.js v24.22.3 / npm 11.19.1:

1. `npm run build`
2. `npm run typecheck`
3. `npm run lint`
4. `npm test`
5. `npm run test:coverage`
6. `npm run cli -- --help`

The unit/integration suite reported 16 test files, 67 passing tests, 0 failing tests, and 0 skipped tests.
Coverage over all included production TypeScript was 85.07% statements, 84.44% branches, 90.66% functions,
and 85.07% lines. Focused modules:

| Module | Statements | Branches | Lines |
|---|---:|---:|---:|
| TCP framing | 100.00% | 94.44% | 100.00% |
| Qt compression | 100.00% | 92.30% | 100.00% |
| Measurement normalization | 100.00% | 92.85% | 100.00% |
| Read-only enforcement | 100.00% | 100.00% | 100.00% |

The aggregate is intentionally lower than 90% because coverage includes all production source modules; the
requested focused modules each meet the 90% line and branch thresholds.

## Safety and Phase 3 Readiness

All automated network activity was limited to loopback mock resources or injected fakes. No production OSM,
Behringer X32, audio equipment, signal generator, firewall, or operating-system network configuration was
contacted or changed. No write capability or MCP server was added.

The repository is ready only for a separately authorized Phase 3 planning/validation step. This recovery report
does not authorize live network access. The [live-validation checklist](./LIVE_VALIDATION_CHECKLIST.md)
continues to require specific written approval and independent equipment shutdown controls.

## Changed Files

Implementation changes are in `src/client/`, `src/measurement/consistency.ts`, and
`src/transport/`. Focused coverage is in `tests/integration/public-client-recovery.test.ts`,
`tests/integration/tcp-safety.test.ts`, and the related unit tests. Documentation is indexed by
[PHASE_2_1_SUMMARY.md](./PHASE_2_1_SUMMARY.md) and [TEST_REPORT.md](./TEST_REPORT.md).
