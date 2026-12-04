# Phase 2.1 Recovery Test Report

## Execution Environment

- Operating system: Windows
- Runtime: Node.js v24.22.3 (LTS)
- npm: 11.19.1
- Vitest: 2.1.9
- Zod: 4.6.7
- Test resources: injected/fake transports and loopback mock server only
- Live OSM or audio equipment: not contacted

## Commands and Results

Commands were run through the installed Node.js LTS runtime:

| Command | Result |
|---|---|
| `npm run build` | Passed |
| `npm run typecheck` | Passed |
| `npm run lint` | Passed |
| `npm test` | 16 test files; 67 passed, 0 failed, 0 skipped |
| `npm run test:coverage` | 16 test files; 67 passed, 0 failed, 0 skipped |
| `npm run cli -- --help` | Passed; printed usage and loopback/live-mode note |

## Coverage

Coverage includes all `src/**/*.ts` files. Aggregate coverage is not configured as a release threshold.

| Metric | Result |
|---|---:|
| Statements | 85.07% |
| Branches | 84.44% |
| Functions | 90.66% |
| Lines | 85.07% |

Required focused modules:

| Module | Statements | Branches | Functions | Lines |
|---|---:|---:|---:|---:|
| TCP framing | 100.00% | 94.44% | 100.00% | 100.00% |
| Qt compression | 100.00% | 92.30% | 100.00% | 100.00% |
| Measurement normalization | 100.00% | 92.85% | 100.00% | 100.00% |
| Read-only enforcement | 100.00% | 100.00% | 100.00% | 100.00% |

## Recovery Test Coverage

- TCP one-frame response, multiple complete frames, partial trailing header/payload, unexpected bytes,
  subsequent-chunk data, fragmented response, native connection termination, and bounded timeout
- Exact endpoint allowlist combinations and no-socket behavior for prohibited or unapproved requests
- Public-client provisional source addition, duplicate addition, removal, unknown removal, reappearance,
  inventory reconciliation, independent server inventories, and conflicting/unapproved origins
- Automatic server expiration, retained history, disconnected source filtering, hello recovery, and shutdown
  cleanup
- Snapshot consistency for changed notifications, changes outside acquisition, unrelated sources/servers,
  removal, disconnection, and final-settings failure
- Compression size-prefix, decompression limit, malformed and trailing zlib data, empty payload, and framing
  limit edge cases

## Safety and Limitations

The mock server listens on loopback. Discovery parser tests inject datagrams without opening a network socket.
No test contacts production subnets. Live mode remains disabled unless explicitly enabled with an exact
allowlisted endpoint.

The pinned native v1.5.2 server sends a response and closes its connection. The client waits for that normal
termination with the request timeout as a bound. It rejects trailing bytes received before termination but
cannot detect bytes arriving only after the peer connection has completed and the client has closed it.
Matching initial/final settings means only that no relevant difference was observed; it does not prove
atomicity or capture time.

No live multicast, independent native Qt fixture, equipment, or Phase 3 validation was performed.
