# Native Fixture Provenance

## Fixture Status

**No native TCP fixture was created.** The approved directory
`C:\Users\ProPres\workspace\OpenSoundMeter-MCP\artifacts\phase3a` was verified empty after the capture
process was stopped. No raw frame, decompressed response JSON, manifest, or snapshot is available.

## Intended Target and Authorization

- Hostname: `PROPRESENTER`
- OSM version advertised by UDP: `v1.5.2`
- Endpoint: `192.168.2.68:49007`
- Interface: Ethernet, index 13, IPv4 `192.168.2.68`
- Server UUID: `{70f4029b-1083-4911-ac80-a9ff73afec95}`
- Source: `Measurement`, UUID `{f8c854f5-1a16-42dd-8ab1-8f33b5c2b84c}`
- Authorized native request types: `requestChanged`, `requestData`
- Storage location approved by the operator: `C:\Users\ProPres\workspace\OpenSoundMeter-MCP\artifacts\phase3a`

The operator reconfirmed the live safety conditions and approved a one-run raw-frame capture approach using
the existing read-only client and an ephemeral socket capture hook. No persistent instrumentation code was
added.

## Discovery Provenance

The preceding passive UDP observation used multicast `239.255.42.42:49007`, joined on `192.168.2.68`, and
filtered packets to sender `192.168.2.68`. It lasted 15 seconds and recorded 15 hellos at an average interval
of approximately 999.9 ms. The latest hello was received at `2026-12-04T19:43:54.675Z`. The hello advertised
generator status `disable`.

## Capture Attempt and Limitations

The existing snapshot flow was invoked under the exact endpoint/source/request guard. During native response
processing, the Node.js process reached approximately 14.5 GB resident memory. It was terminated as an
unexpected resource condition. The approved directory contained no output afterward.

The capture existed only in process memory and was lost on termination. The exact last completed native
request, response frame bytes, frame hashes, response JSON, and snapshot values are therefore unavailable.
No fixture provenance claim can be made for a response that was not persisted.

Do not treat this report as a replayable fixture. No live retry or Phase 3B work was performed.
