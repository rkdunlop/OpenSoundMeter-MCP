# OpenSoundMeter-MCP

Integration project for exposing verified Open Sound Meter capabilities through an MCP server that can work alongside an existing Behringer X32 OSC integration.

## Project layout

- `upstream/osm/` - upstream Open Sound Meter application checkout
- `research/` - protocol, measurement, architecture, safety, and validation research
- `src/` - OpenSoundMeter-MCP implementation
- `tests/` - mock, protocol, and integration tests

The upstream application source is read-only research reference material. Do not activate an audio generator or change live audio equipment through this project.

## Development status

This repository currently contains the upstream source and completed read-only research. MCP implementation has not started.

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

Phase 2 provides an offline/read-only protocol client. It includes UDP discovery, TCP framing and qCompress-compatible decompression, read-only request enforcement, registries, normalization, freshness metadata, snapshot storage, a loopback mock server, and a diagnostic CLI.

The MCP server is not implemented. Native `update`, `command`, `store`, and generator operations are deliberately unavailable.

## Installation

Use Node.js 20 or newer and npm:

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

Node.js 20 or a maintained Node.js 20+ LTS release is recommended. The package lockfile provides reproducible
npm installation. The observed Windows runtime was Node.js v26.13.1, which is newer than an LTS-only baseline;
core behavior was not live-network validated on that runtime.
