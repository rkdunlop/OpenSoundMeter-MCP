# Phase 2 Test Report

## Execution Environment

- Report date: 2026-12-03
- Operating system: Windows
- Execution shell: Windows PowerShell
- Node.js: v26.13.1
- npm: 11.20.0
- Vitest: 2.1.9
- Zod: 4.6.7
- TypeScript: 5.7.x
- Live OSM server: not used
- Live audio equipment: not used

The test suite was executed in the Windows workspace with loopback/mock-only resources.

## Commands and Results

| Command | Result |
|---|---|
| `npm run build` | Passed |
| `npm run typecheck` | Passed |
| `npm run lint` | Passed |
| `npm test` | 15 files passed, 41 tests passed |
| `npm run test:coverage` | 15 files passed, 41 tests passed |
| `npm run cli -- --help` | Passed |

## Overall Coverage

Coverage produced by `npm run test:coverage` on 2026-12-03:

| Metric | Result |
|---|---:|
| Statement | 76.65% |
| Branch | 78.76% |
| Function | 81.42% |
| Line | 76.65% |

The coverage configuration includes protocol, measurement, and storage source modules. The actual results show that the overall statement and line targets are satisfied, while the overall branch target of 90% is not yet satisfied.

## Required Module Coverage

| Module | Statements | Branches | Functions | Lines |
|---|---:|---:|---:|---:|
| Protocol framing | 95.74% | 88.88% | 100.00% | 95.74% |
| Qt compression | 96.66% | 78.26% | 100.00% | 96.66% |
| Measurement normalization | 100.00% | 92.85% | 100.00% | 100.00% |
| Read-only enforcement | 100.00% | 100.00% | 100.00% | 100.00% |
| Measurement freshness | 96.00% | 84.21% | 100.00% | 96.00% |
| Zod schemas | 100.00% | 100.00% | 100.00% | 100.00% |
| Snapshot storage | 89.28% | 90.00% | 75.00% | 89.28% |
| Snapshot consistency | 100.00% | 100.00% | 100.00% | 100.00% |
| Freshness | 100.00% | 100.00% | 100.00% | 100.00% |
| UDP discovery | 57.97% | 72.72% | 50.00% | 57.97% |
| TCP transport | 81.72% | 77.27% | 100.00% | 81.72% |
| Server registry | 83.07% | 76.19% | 62.50% | 83.07% |
| Source registry | 100.00% | 100.00% | 100.00% | 100.00% |
| Public OSM client | 73.62% | 37.50% | 60.00% | 73.62% |

The target is satisfied for measurement normalization and read-only enforcement. Framing, compression,
freshness, consistency, UDP discovery, TCP transport, public client, and other modules now have explicit
reporting. Framing branch coverage remains 88.88% and Qt compression branch coverage remains 78.26%.
These are explicitly documented exceptions requiring additional decompression stream/error-path tests.
Before-and-after coverage is 96.91% overall statements to 76.65% after production-module expansion;
the reduction reflects accurate inclusion of all production modules rather than excluding low-covered code.

## Automated Tests

Additional Phase 2.1 tests cover:

- Duplicate and conflicting UDP server advertisements
- Stale server expiration and source UUID separation
- Added, removed, changed, and readyRead notification parsing
- A/B/C/Z and Fast/Slow level parsing
- Snapshot initial/final settings matching and changed/missing/error states
- Source removal and source-change consistency warnings
- Socket-factory read-only safety and aborted TCP requests
- Unexpected TCP UUID/message types and malformed JSON
- Zod envelope validation

### Unit: TCP framing

- Uses a little-endian four-byte payload length.
- Reassembles a frame split across a header fragment and payload fragment.
- Rejects oversized and negative payload declarations.

### Unit: Qt compression

- Round-trips JSON and verifies the Qt uncompressed-size prefix.
- Supports the defined zero-length Qt payload.
- Rejects decompression declarations that exceed limits and size mismatches.

### Unit: Measurement normalization

- Converts linear magnitude 1 to 0 dB and radians to degrees.
- Returns no dB value for zero magnitude.
- Preserves raw bin values and flags invalid coherence and non-monotonic frequencies.
- Preserves valid raw impulse amplitudes and rejects malformed impulse data.
- Handles missing arrays, malformed rows, NaN, and infinite values.

### Unit: Read-only enforcement

- Allows `requestChanged`.
- Allows `requestData`.
- Rejects `update`, `command`, `store`, `resetAverage`, `applyAutoGain`, and unknown messages.
- Constructs a stable read-only request envelope.

### Unit: Freshness

- Verifies capture time remains unknown instead of being derived from network receipt.
- Classifies disconnected, inactive, and stored sources conservatively.
- Distinguishes recent from stale network activity.

### Unit: Snapshot storage

- Saves and round-trips a snapshot fixture.
- Rejects accidental overwrite.
- Rejects a path-traversal snapshot identifier.

### Unit: Zod schemas

- Validates hello, notification, source-settings, and source-data envelopes.

### Integration: Mock transport

- Starts a mock server only on `127.0.0.1`.
- Sends an approved loopback `requestData` request.
- Receives and decodes a Qt-compressed mock `sourceData` response.
- Stops the mock server in a `finally` block.

## Read-Only and Endpoint Audit

Production TCP requests are implemented as `requestChanged` or `requestData` through `assertReadOnlyMessage`. The public TCP method rejects every other message before opening a socket.

TCP sockets are opened only after exact IP and TCP-port allowlist validation. `OsmClient` additionally requires `liveMode: true` and an approved endpoint before a live settings or measurement request. No public write method or write configuration flag exists.

UDP discovery opens a listener and joins multicast; it does not transmit discovery traffic. The mock UDP socket binds loopback and sends its synthetic hello only to `127.0.0.1`.

## Mock Isolation

The standalone mock server has loopback defaults:

- TCP host: `127.0.0.1`
- UDP host/bind target: `127.0.0.1`
- Configurable test ports

The mock integration test uses the loopback address and is not configured with the production subnet or an advertised production host. It cannot contact production equipment through the test fixture as written.

## Unexecuted Areas

The following areas have not been executed against the actual native server or physical network:

- Live UDP multicast membership and interface behavior
- Native Qt server interaction
- Native compression produced by an independently built Qt fixture
- Live source settings and data equivalence
- Live calibration semantics
- Windows multicast/reuse behavior across multiple adapters
- Hardware and firewall behavior
- Live TCP fragmented response behavior

## Dependency Compatibility

- Zod was upgraded from 3.24.x to 4.6.7 after `npm audit --omit=dev` identified a production Zod advisory.
- Zod 4.6.7 passed the build and all 41 automated tests.
- `npm audit --omit=dev` then reported 0 production vulnerabilities.
- The observed Node.js runtime was v26.13.1. Node.js 20+ is declared; Node.js 20 or 22 maintained LTS is the
  reproducible recommendation for production use. Windows live multicast behavior remains untested.
