# OpenSoundMeter-MCP

Read-only Open Sound Meter protocol client and research project. The MCP server and X32 integration are not implemented.

## Project layout

- `upstream/osm/` - upstream Open Sound Meter application checkout
- `research/` - protocol, measurement, architecture, safety, and validation research
- `src/` - OpenSoundMeter-MCP implementation
- `tests/` - mock, protocol, and integration tests

The upstream application source is read-only research reference material. Do not activate an audio generator or change live audio equipment through this project.

## Development status

Phase 2.1 recovery is implemented and validated with offline tests. The client supports passive UDP discovery,
read-only TCP retrieval, source/server state, freshness metadata, and local snapshots. MCP server implementation
and live equipment validation are not included.

## Research

Start with [research/RESEARCH_SUMMARY.md](research/RESEARCH_SUMMARY.md), then consult the protocol and API references:

- [research/API_REFERENCE.md](research/API_REFERENCE.md)
- [research/NETWORK_PROTOCOL.md](research/NETWORK_PROTOCOL.md)
- [research/MEASUREMENT_CAPABILITIES.md](research/MEASUREMENT_CAPABILITIES.md)
- [research/SOURCE_CODE_MAP.md](research/SOURCE_CODE_MAP.md)
- [research/MCP_ARCHITECTURE.md](research/MCP_ARCHITECTURE.md)
- [research/SAFETY_REQUIREMENTS.md](research/SAFETY_REQUIREMENTS.md)
- [research/VALIDATION_PLAN.md](research/VALIDATION_PLAN.md)

## Phase 2 status

Phase 2 provides an offline/read-only protocol client. It includes UDP discovery and notifications, bounded TCP
framing and qCompress-compatible decompression, read-only request enforcement, registries, normalization,
freshness metadata, snapshot consistency checks and storage, a loopback mock server, and a diagnostic CLI.

The MCP server is not implemented. Native `update`, `command`, `store`, and generator operations are deliberately unavailable.

## Installation

Use Node.js 20 or newer and npm. Node.js 24 LTS was used for the Windows recovery validation:

```powershell
npm install
npm run build
```

Windows PowerShell:

```powershell
winget install OpenJS.NodeJS.LTS
npm install
npm run build
npm test
```

## Commands

```powershell
npm run cli -- --help
npm run cli -- mock --tcp-port 49107 --udp-port 49107
npm run cli -- discover --tcp-port 49107 --udp-port 49107
npm run cli -- sources --tcp-port 49107 --udp-port 49107
npm run cli -- settings --tcp-port 49107 --udp-port 49107
npm run cli -- measurement --tcp-port 49107 --udp-port 49107
npm run cli -- snapshot --tcp-port 49107 --udp-port 49107 --output .\snapshots
npm run cli -- health --tcp-port 49107 --udp-port 49107
```

All CLI commands except `mock` and help default to the loopback mock. Live mode requires both `--live` and `--ip`:

```powershell
npm run cli -- settings --live --ip 192.168.1.50 --tcp-port 49007
```

Live mode is disabled for normal operation and must only be used for separately approved read-only testing.

## Validation

```powershell
npm run build
npm run typecheck
npm run lint
npm test
npm run test:coverage
```

## Safety limitations

- No authentication or encryption exists in the native protocol.
- No live connection is approved by default.
- No write or arbitrary native command API is exposed.
- UDP receipt time is not a measurement capture timestamp.
- Network disconnection does not guarantee native generator shutdown.
- Use independent physical/hardware shutdown controls.
- Do not expose OSM or forward its TCP/UDP ports to the public internet.

## Phase 2.1 hardening

The offline hardening release adds deterministic UDP hello/notification parsing tests, server/source registries,
structured A/B/C/Z and Fast/Slow level parsing, initial/final settings consistency checks, and TCP safety tests
with socket factories and abort signals.

Node.js 20 or a maintained Node.js LTS release is recommended. The package lockfile provides reproducible npm
installation. Recovery validation used Node.js 24.22.3 on Windows with mock/loopback-only tests; no live
multicast or equipment behavior was tested.

## Phase 2.1 recovery

Added notifications create provisional source records only from native UUID, object name, and group fields;
subsequent hello inventories reconcile complete source metadata. Discovery expires stale servers automatically,
retains their records for diagnostics, and hides disconnected sources until a valid hello returns.

The pinned v1.5.2 TCP server closes its connection after a response. The client accepts one complete frame and
waits for normal peer termination, bounded by the request timeout, to detect trailing frames. Data arriving
only after the client has completed and closed the connection cannot be detected. Snapshot settings matches
and network notifications do not establish atomicity or measurement capture time.

## Phase 3A.2 resource safety

The recovery implementation replaces repeated zlib-prefix inflation with one bounded `inflateSync` pass and
uses Node 26 zlib stream semantics to reject trailing and malformed payloads. Frame reads use a four-byte header
followed by a preallocated payload buffer and cumulative byte limits. Request-specific policies are 1 MiB for
`requestChanged` and 10 MiB for `requestData`, with native Measurement row bounds of 32,768 frequency rows and
65,536 impulse rows.

Snapshot JSON and fixture storage are separately bounded. Live validation remains disabled for normal operation.
Independent Windows Job Object supervision is not yet established; the supervisor fails closed rather than
authorizing live requests. No live OSM, UDP discovery, or audio equipment operation is performed by these tests.
