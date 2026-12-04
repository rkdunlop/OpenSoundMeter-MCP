# MCP Architecture

## Recommendation

Read-only MCP implementation: **TypeScript/Node.js** is the preferred language.

Rationale:

- Node has mature UDP4/TCP libraries and the existing Bitfocus module is JavaScript.
- MCP SDK availability and JSON-first protocol fit Node.
- The native OSM protocol has no binary audio stream, only JSON and four-byte TCP framing.
- C++/Qt would add needless complexity for an MCP service.
- Python would be suitable for analysis or fixtures, but Node is a better fit for an always-on network service.

No MCP server or SDK integration is implemented in this phase.

## Recommended architecture

1. OSM transport service
   - UDP multicast listener on `239.255.42.42:49007`
   - hello tracking and source registry
   - TCP client with little-endian 4-byte header
   - automatic `qCompress` response decoding
2. Snapshot service
   - local receive timestamps
   - sourceData cache
   - source state, server state, freshness
   - malformed packet/error counters
3. MCP read-only tools
   - discovery
   - source/settings retrieval
   - sourceData retrieval
   - local snapshots and comparison
4. Future write adapter
   - disabled by default
   - explicit authorization and separate generator role
   - never automatically apply recommendations

## Proposed tool definitions

These are MCP tools, not native OSM commands.

### `osm_discover`

- Purpose: list recently seen OSM servers and sources
- Inputs: `{timeoutMs?: number}`
- Output: servers, sources, lastHelloAt, multicast, TCP port
- Capability: UDP hello
- Failure: multicast unavailable, no hello
- Safety: read-only
- Feasibility: high

### `osm_connect`

- Purpose: manually select or validate a server endpoint
- Inputs: `{host: string, port?: number}`
- Output: connection health and server metadata
- Capability: TCP 49007
- Failure: timeout, refused, malformed response
- Safety: read-only
- Feasibility: high

### `osm_list_sources`

- Purpose: enumerate source UUID, name, object type, active state
- Inputs: `{serverId?: string}`
- Output: source records
- Capability: UDP hello; optional TCP `requestChanged`
- Failure: stale server, source removed
- Safety: read-only
- Feasibility: high

### `osm_get_source_settings`

- Purpose: retrieve verified source properties
- Inputs: `{serverId: string, sourceId: string}`
- Output: JSON property object
- Native message: `requestChanged`
- Failure: source not found; TCP timeout
- Safety: read-only
- Feasibility: high

### `osm_get_measurement`

- Purpose: retrieve and normalize frequency/time arrays
- Inputs: `{serverId: string, sourceId: string, includeRawPhase?: boolean}`
- Output: metadata and arrays with units, receive time, freshness
- Native message: `requestData`
- Failure: no active source, timeout, malformed array
- Safety: read-only
- Feasibility: high

### `osm_get_levels`

- Purpose: retrieve latest A/B/C/Z Fast/Slow level multicast data
- Inputs: `{serverId?: string, sourceId: string}`
- Output: level map with receive age
- Capability: UDP `levels`
- Failure: no update; source type does not expose levels
- Safety: read-only
- Feasibility: high

### `osm_get_snapshot`

- Purpose: atomically package server/source settings and measurement state
- Inputs: `{serverId: string, sourceId: string}`
- Output: settings, ftdata, timeData, cache timestamps
- Required: source settings + requestData
- Failure: partial retrieval
- Safety: read-only
- Feasibility: high

### `osm_compare_snapshots`

- Purpose: compare local archived measurements
- Inputs: `{leftSnapshotId: string, rightSnapshotId: string, binsOrTimeRange?: object}`
- Output: structured deltas and metadata
- Required: no live OSM capability; local data
- Failure: missing/incompatible snapshots
- Safety: read-only
- Feasibility: high

### `osm_archive_snapshot`

- Purpose: persist a normalized snapshot locally
- Inputs: `{serverId: string, sourceId: string, label?: string}`
- Output: archive identifier
- Required: read-only retrieval
- Failure: storage error
- Safety: read-only
- Feasibility: high

## Proposed future write tools

Not implementable as read-only MCP tools and not included in initial server:

- `osm_set_source_property`: native `update`
- `osm_store_source`: native `store` command
- `osm_reset_measurement_average`: native `resetAverage`
- `osm_apply_auto_gain`: native `applyAutoGain`
- `osm_set_generator_property`
- `osm_set_generator_enabled`

These require the full safety model in `SAFETY_REQUIREMENTS.md`.

## Protocol adaptation details

- Parse UDP JSON and reject non-OSM API values.
- Use sender address plus hello `port`, not UDP sender port.
- Maintain server UUID separate from source UUID.
- Implement TCP payload size validation and a 10-second request timeout.
- qUncompress response data.
- Reset stale source state according to receive time.
- Do not infer dB by unit; preserve raw linear magnitude and expose documented converted values where the local implementation supplies them.

## Existing X32 integration boundary

The MCP server should integrate by exposing normalized, timestamped measurement snapshots and mixer state references. It must not issue X32 OSC commands directly or infer a measurement-to-mixer mapping. Correlation and recommendation layers need human approval.
