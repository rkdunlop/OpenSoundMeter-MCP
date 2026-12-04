# Research Corrections

The Phase 1 conclusions are reviewed against `upstream/osm` at commit `1e08de2322f5e8849e1ba39e1d3993187a7cc75c` (`v1.5.2`).

| Original conclusion | Corrected conclusion | Source | Implementation impact |
|---|---|---|---|
| Responses are atomically retrievable | Settings and measurement arrays require separate `requestChanged` and `requestData` calls | `src/remote/server.cpp:166-300` | Snapshot stores separate timestamps and reports potentially inconsistent state |
| Receive time represents measurement freshness | `sourceData` has no capture timestamp or sequence | `src/remote/server.cpp:269-300` | Capture time remains explicitly unknown |
| UDP activity proves new measurement data | `readyRead` notifies activity and `sourceData` may contain stored or unchanged data | `src/remote/remoteclient.cpp:252-270` | Only recent activity, stale, unknown, and stored classifications are used |
| Qt response payload is conventionally compressed | Responses use a four-byte big-endian uncompressed-size prefix followed by zlib data | `src/remote/network.cpp:84-150` | Client validates prefix and decompressed size |
| TCP is robust to fragmented requests | Native Qt receiver reads the header once and can mishandle 1-3 header bytes | `src/remote/tcpreciever.cpp:29-74` | Client handles fragmentation on receive; mock and docs require full client requests |
| Network watchdog guarantees shutdown | UDP loss is not a native generator emergency stop | `src/remote/generatorremote.cpp:119-151`; `src/remote/server.cpp:280-325` | Generator control is absent and physical/hardware shutdown is required |
| UUID identifies a trusted endpoint | UUID is not authentication or authorization | `src/remote/server.cpp:145-277` | Explicit IP/TCP allowlist is mandatory |

Unresolved: exact live FFT resolution, calibration behavior, active-source semantics for every stored/group source, and cross-version stability.
