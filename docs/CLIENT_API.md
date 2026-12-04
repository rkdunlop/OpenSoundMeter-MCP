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

- `discover()` - starts UDP discovery and returns the current server registry
- `stopDiscovery()` - closes the UDP listener
- `listSources(serverUuid?)` - lists source records
- `getSourceSettings(serverUuid, sourceUuid)` - read-only `requestChanged`
- `getMeasurement(serverUuid, sourceUuid)` - read-only `requestData`
- `createSnapshot(serverUuid, sourceUuid, options)` - acquires settings and data and optionally stores JSON locally
- `onLevels(listener)` - receives parsed level notification metadata

Additional exports:

- `parseLevelNotification()` parses A/B/C/Z Fast/Slow data and preserves native data
- `compareSnapshotSettings()` compares canonical relevant settings
- `canonicalSettings()` produces a deterministic relevant-settings representation

The transport rejects `update`, `command`, `store`, `resetAverage`, `applyAutoGain`, generator modifications, unknown messages, and unapproved endpoints.

Errors are JavaScript `Error` instances. Network and protocol violations use descriptive names including `EndpointNotApprovedError`, `ReadOnlyViolationError`, `PayloadLimitError`, and `CompressionError`.
