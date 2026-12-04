# Client API

## Public exports

The package entry point exports `OsmClient`, protocol framing/compression, discovery and registry classes, normalization helpers, snapshot types, and `SnapshotStore`.

## `OsmClient`

Create a mock/offline client by default:

```ts
import { OsmClient } from "opensoundmeter-mcp";

const client = new OsmClient({ udpPort: 49107 });
await client.discover();
```

Live access requires both `liveMode: true` and an exact approved endpoint:

```ts
const client = new OsmClient({
  liveMode: true,
  approvedEndpoints: [{ ip: "192.168.1.50", tcpPort: 49007 }]
});
```

Available methods:

- `discover()` - starts passive UDP discovery and returns the current server registry; stale servers are automatically marked disconnected
- `stopDiscovery()` - closes the UDP listener and clears the expiration timer and client notification listener
- `listSources(serverUuid?)` - lists sources belonging to non-disconnected servers
- `getSourceSettings(serverUuid, sourceUuid)` - read-only `requestChanged`
- `getMeasurement(serverUuid, sourceUuid)` - read-only `requestData`
- `createSnapshot(serverUuid, sourceUuid, options)` - acquires settings and data and optionally stores JSON locally
- `onLevels(listener)` - receives parsed level notification metadata

`serverExpirationMs` configures the expiration threshold (default 5 seconds). Expiration is evaluated every
second while discovery is running. Disconnected server records remain available for diagnostics; their sources
are omitted from `listSources()` until a valid hello is received.

An `added` notification can create a provisional source using the verified native source UUID, object name,
and optional group UUID. A later hello inventory reconciles it to complete metadata. This does not trigger a
TCP request. Source identity is scoped by both server UUID and source UUID.

The TCP client accepts one response frame and waits for the native server's connection end before resolving.
The existing request timeout bounds this wait. It rejects trailing bytes received before termination, but
cannot detect bytes that arrive only after the peer connection has completed and the client has closed it.

Additional exports:

- `parseLevelNotification()` parses A/B/C/Z Fast/Slow data and preserves native data
- `compareSnapshotSettings()` compares canonical relevant settings
- `canonicalSettings()` produces a deterministic relevant-settings representation

The transport rejects `update`, `command`, `store`, `resetAverage`, `applyAutoGain`, generator modifications, unknown messages, and unapproved endpoints.
Live requests additionally require `liveMode: true` and an exact IP/TCP-port allowlist match. Conflicting
advertisements do not redirect the accepted server endpoint.

Errors are JavaScript `Error` instances. Network and protocol violations use descriptive names including `EndpointNotApprovedError`, `ReadOnlyViolationError`, `PayloadLimitError`, and `CompressionError`.
