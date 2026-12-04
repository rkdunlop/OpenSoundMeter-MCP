# Research Summary

## Repository findings

- Repository: <https://github.com/psmokotnin/osm>
- Inspected branch: `master`
- Inspected commit: `1e08de2322f5e8849e1ba39e1d3993187a7cc75c`
- Latest stable tag: `v1.5.2`
- Stable/development API difference: none; tag resolves to the inspected commit
- Independently versioned API: none

## Verified capabilities

- UDP multicast discovery and notifications on `239.255.42.42:49007`
- UDP broadcast hello fallback
- TCP JSON RPC on 49007
- Little-endian 4-byte TCP header
- qCompressed TCP responses
- Source enumeration, settings, and data requests
- Measurement frequency and time arrays
- Phase, coherence, linear magnitude, and impulse time/value
- A/B/C/Z Fast/Slow level notifications
- Stored measurement enumeration and source properties
- Source/group membership
- Generic Qt property updates
- Native measurement commands: `store`, `resetAverage`, `applyAutoGain`
- Generator read/write properties under the remote generator gate
- Nine native generator types

## Important limitations

- No authentication, authorization, TLS, or audit logging
- No sourceData timestamp or sequence number
- No remote validity indicator
- No group delay field
- No full peak/RMS structured measurement API
- No measurement export command
- No native device/channel exposure in the remote generator model
- Generic property updates have weak native range and allowlist enforcement
- Generator has no native disconnect shutdown behavior
- TCP response format is Qt-compressed JSON
- UDP hello/time field is not a reliable measurement timestamp
- Third-party module only consumes level UDP messages

## Unsupported or unverified

Verified unsupported remotely:

- export/save methods
- remote device/channel generator properties
- native peak/RMS in `ftdata` under current server implementation

Unverified:

- exact valid ranges for delay/gain/average/window values
- exact update cadence for sourceData beyond timer implementation
- group delay and Nyquist data
- stored-measurement capture semantics across all source types
- cross-version stability

## Third-party implementation

The Bitfocus module `companion-module-smokotnin-opensoundmeter` at commit `18ccd1c3a6f344b62b6e0c4cac8e9820f55617db` listens for UDP multicast level messages and exposes A/B/Z Fast/Slow variables plus local peak/minimum tracking. It has MIT licensing.

Its implementation is a reusable discovery/UDP pattern but does not implement TCP, source discovery over `hello`, sourceData retrieval, or state-changing commands. It also claims no multiple-source or multiple-instance support.

## Technical blockers

- Protocol fragmentation behavior is incomplete for 1-3 header bytes.
- No error codes or command success acknowledgement.
- No measurement freshness metadata.
- No native gain range.
- No live-test evidence is available in source-only review.
- Exact FFT frequency resolution and level calibration behavior require live/mock validation.

## Risks

- Running with untrusted network clients could permit measurement changes or generator activation.
- Multicast traffic can expose measurement levels and source metadata.
- Malicious or malformed clients could trigger native Qt property writes or method invocation.
- Stale measurements can appear fresh without receive tracking.
- Generator activation can present a serious audio safety hazard.

## Recommended next steps

1. Build a mock OSM server and a read-only Node TypeScript client.
2. Add fixture tests for UDP, TCP framing, qCompress, and malformed messages.
3. Run an approved read-only live test.
4. Implement local freshness and snapshot archiving.
5. Integrate MCP discovery and snapshot tools.
6. Add explicit human-authorized writes only after the safety model is implemented.
7. Do not begin write or generator integration until native live behavior and ranges are confirmed.

## MCP feasibility

**Read-only MCP server: feasible.**

The official source provides enough transport and data structure evidence to implement discovery, source enumeration, settings retrieval, frequency/time data retrieval, level subscription, and local snapshots. A read-only implementation should not depend on the Companion module for protocol authority.

The overall write-enabled implementation is feasible only as a controlled follow-on, because native security and range validation are insufficient.
