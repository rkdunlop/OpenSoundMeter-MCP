# Phase 2.1 Summary

## Implementation Changes

- Completed deterministic UDP hello and notification parsing hooks.
- Expanded server registry support for duplicate hellos, stale expiration, source inventory, endpoint conflicts,
  unsupported versions, and connection status.
- Protected approved endpoints when a server UUID advertises a conflicting IP or TCP port.
- Added structured A/B/C/Z and Fast/Slow level parsing while preserving native data and unknown calibration.
- Added initial/final settings consistency with canonical relevant-settings comparisons.
- Added consistency classifications: no relevant settings change, potentially inconsistent, unknown, and incomplete.
- Added request cancellation and injected socket factories to the TCP transport.
- Added TCP response UUID/message validation and trailing-byte rejection.
- Expanded framing, compression, registry, level, freshness, and safety tests.
- Upgraded Zod to 4.6.7 after a production advisory.

## Defects Resolved

- Snapshot retrieval now performs initial settings, measurement, and final settings requests.
- Source changes and removals can mark snapshots potentially inconsistent.
- Conflicting advertisements no longer silently replace the previously discovered endpoint.
- Level notifications no longer expose only an opaque object.
- TCP transport can be canceled and tested without real sockets.
- A Zod production advisory was removed.

## Before-and-After Coverage

The original report covered 96.91% statement/line and 86.88% branch with selected modules. Phase 2.1 expands
coverage reporting to all production modules and reports 76.65% statement/line, 78.76% branch, and 81.42%
function coverage. The lower aggregate reflects inclusion of previously excluded modules, not a passing behavior
rate by proxy.

The current required-module results are:

| Module | Statements | Branches | Lines |
|---|---:|---:|---:|
| Protocol framing | 95.74% | 88.88% | 95.74% |
| Qt compression | 96.66% | 78.26% | 96.66% |
| Measurement normalization | 100.00% | 92.85% | 100.00% |
| Read-only enforcement | 100.00% | 100.00% | 100.00% |
| Snapshot consistency | 100.00% | 100.00% | 100.00% |
| Freshness | 100.00% | 100.00% | 100.00% |

## UDP State Management

The UDP parser accepts hello and verified notification types, uses receipt timestamps, tracks repeated hello
messages, and marks source notifications. Registry methods support expiration and duplicate servers. Source
removal removes the source inventory entry. Conflicting hello endpoints are retained as warnings and do not
replace the original endpoint.

Live multicast behavior and native packet cadence remain deferred.

## Snapshot Consistency

Snapshot acquisition records initial settings, measurement request/response, final settings, duration, source
changes, and settings comparison. A matching canonical result is only `no_relevant_settings_change_detected`;
it does not establish native atomicity or actual capture time. Missing or failed final settings produce
`unknown` or `incomplete`. Source removal or changes produce `potentially_inconsistent`.

## Read-Only and Endpoint Safety

Only `requestChanged` and `requestData` reach the transport. Prohibited messages are rejected before socket
creation. Live mode and exact IP/TCP allowlist validation are required. Conflicting advertisements cannot replace
the approved endpoint. Local snapshot writes do not call native `store`.

Socket-factory integration tests demonstrate that prohibited and unapproved requests never initiate sockets.

## Dependency Compatibility

- Node.js 20+ remains declared.
- The development environment used Node.js v26.13.1.
- Zod 4.6.7 passed build and tests.
- `npm audit --omit=dev` reports zero production vulnerabilities.
- Package-lock reproducible installation is present.
- Maintained Node.js LTS on Windows remains the recommended deployment baseline.

## Remaining Coverage and Implementation Gaps

- Qt compression branch coverage remains below 90%.
- Protocol framing branch coverage remains below 90%.
- UDP discovery and public OSM client branch coverage remain below target.
- TCP transport branch coverage remains below target.
- Independent Qt fixture provenance is unavailable offline.
- Native live UDP/TCP behavior remains untested.
- Full notification state-machine behavior is not live-verified.
- Level notification freshness can use receipt time but not native capture time.

## Unresolved Research Questions

- Exact live FFT resolution and row cadence
- Stored-source capture semantics
- Native `module` units
- Delay/estimated delay units and ranges
- Calibration and gain/offset semantics
- Frequency weighting calibration and SPL validity
- Cross-version stability
- Native behavior under fragmented requests and all network adapters

## Deferred Live Validation

Live validation requires separate approval. It must begin with a verified generator-off/native remote-generator-
disabled state, separate passive discovery from TCP access, and independent shutdown controls. Malformed,
oversized, forced-fragmentation, and failure-injection tests remain mock-only.

## Phase 3 Readiness

Phase 2.1 is ready for separate Phase 3 approval. No live OSM, X32, microphone, amplifier, or PA contact was
performed. No native setting or generator state was modified.
