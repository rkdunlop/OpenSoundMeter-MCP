# Phase 3A.1 — TCP Memory Exhaustion Incident Report

**Status:** Forensic investigation only; no recovery changes implemented
**Incident date:** 2026-12-04
**Repository baseline:** `main`, `8e1c18ee558eaf3930fd778492a2b4647621baad`

## 1. Executive summary

During the authorized Phase 3A read-only validation attempt, a Node.js process reached an observed working set of approximately 14.5 GB. The operator stopped it. There was no retry; no raw response, fixture, or snapshot was saved. The exact last completed request and processing step are unknown.

The ephemeral capture script is recoverable verbatim from the session event log. It invoked the generated production `OsmClient.createSnapshot` flow, with the production TCP client, frame accumulator, and Qt decompressor still active. The hook added an unbounded copied-chunk capture listener; it did not replace or bypass the production transport or its configured per-frame/decompression limits. It did add memory copies and retained buffers.

Two production paths are especially suspicious, but neither can be established as the incident cause without response bytes or stage diagnostics:

1. `qtDecompress` retries zlib inflation against every prefix of the compressed payload. Each individual inflation has a 16 MiB output cap, but total inflation work and allocation churn are not bounded.
2. `FrameAccumulator.push` concatenates the accumulated buffer with every socket chunk before validating the declared frame size. The native server writes in chunks of up to 32,767 bytes; for a near-16-MiB frame, repeated concatenation can copy several GiB cumulatively. This is an allocation-volume estimate, not evidence that such a frame was received.

The hook also registers a second `data` listener and retains copies of received chunks. Its later verification code would concatenate and retain additional copies, then perform a separate `inflateSync` without an output cap. That later verification is ordered after the snapshot flow; the reported empty output directory is consistent with it not having been reached. No evidence proves the exact point of failure.

**Root cause: INSUFFICIENT EVIDENCE.** Repeated-prefix decompression and repeated buffer concatenation are **PROBABLE contributors**; capture copies and object/serialization amplification are **POSSIBLE contributors**. The report recommends first fixing and testing bounded processing, then validating settings alone in a resource-limited process before separately authorizing any measurement request.

## 2. Incident timeline

Times are local unless marked UTC; precision reflects the preserved records.

| Time | Observation |
|---|---|
| Before the attempt | Offline validation had previously passed. The operator reconfirmed safety conditions and authorized only `requestChanged` and `requestData` to `192.168.2.68:49007`. |
| About 14:48:07 | Session execution record starts the PowerShell command; it initializes FNM and selects Node `26.14.0`. |
| About 14:48:28 | Node child process PID `7604` was observed running under a PowerShell parent (PID `35964`). |
| About 14:51:30 | A process/socket query recorded `WorkingSet64` and CPU observations. The query returned no TCP endpoint row for PID `7604`; it did show a UDP socket bound to `0.0.0.0:51607`, whose origin is unresolved. |
| About 14:51:32 | A second memory/CPU sample showed a further increase in working set and CPU time. |
| About 14:51:41 | The operator stopped PID `7604`. No retry followed. |
| After termination | The approved `artifacts\phase3a` directory was observed empty. No native response, fixture, or snapshot was preserved. |

Passive UDP discovery had previously observed 15 hellos from `192.168.2.68`, approximately one second apart: hostname `PROPRESENTER`, OSM `v1.5.2`, server UUID `{70f4029b-1083-4911-ac80-a9ff73afec95}`, source `Measurement` UUID `{f8c854f5-1a16-42dd-8ab1-8f33b5c2b84c}`, advertised TCP port `49007`, and generator status `disable`. This discovery is context only; it does not establish that a TCP response was received.

## 3. Available evidence

| Evidence | What it establishes | What it does not establish |
|---|---|---|
| Session event log: `C:\Users\ProPres\.copilot\session-state\ddfabb6c-dd42-4619-9390-fb7abc4811a6\events.jsonl`, tool call `call_46cf2841b2a148cc95f166d4f39f06ea` | Exact PowerShell invocation and full 373-line inline JavaScript module are retained. The script body is 16,423 UTF-8 bytes; SHA-256 `ebe6b9606ab067515b4b099d5110db782c2a4ce879924cd1f8bdc1bb24c55aa5`. | A standalone script file was not created. |
| Process observations | PID `7604`, PowerShell parent PID `35964`, FNM-managed Node path, CPU time, and two `WorkingSet64` samples. | No continuous peak trace, private-byte/commit measurement, or per-allocation profile. |
| First sample | CPU `249.6875` seconds; `WorkingSet64` `14,433,751,040` bytes. | Does not identify which phase consumed memory. |
| Second sample, about two seconds later | CPU `252.875` seconds; `WorkingSet64` `14,533,111,808` bytes. | Not a peak or a measure of cumulative allocations. |
| Socket query | No TCP row for PID `7604` at query time; UDP bound to `0.0.0.0:51607`. | Does not prove there was never a TCP connection or identify the UDP socket's origin. |
| Terminal and script output | The script's only planned `console.log` was at the very end. No intermediate progress was emitted. | No request count, response bytes, exception, or last successful stage. |
| Approved output directory | Reported empty after termination. | Does not distinguish among failure during a request, parsing/normalization, or before snapshot persistence. |
| Git/session records | At the recorded repository baseline, branch `main`, commit `8e1c18ee558eaf3930fd778492a2b4647621baad`. | No incident-time hashes were recorded for ignored `dist` outputs or the running process image. |

The displayed `14.5 GB` is a rounded description of the observed **resident working set** (`WorkingSet64`), not private bytes, committed memory, or a measured peak. The incident command selected Node `26.14.0` through FNM; it did not print `process.version`. No separate `npm` command ran during the capture.

The earlier Phase 3A reports contain the discovery and failure outcome:
[`PHASE_3A_VALIDATION_REPORT.md`](PHASE_3A_VALIDATION_REPORT.md),
[`NATIVE_COMPATIBILITY_REPORT.md`](NATIVE_COMPATIBILITY_REPORT.md), and
[`NATIVE_FIXTURE_PROVENANCE.md`](NATIVE_FIXTURE_PROVENANCE.md).
The recovery, test, and live-validation context is in
[`PHASE_2_1_RECOVERY_REPORT.md`](PHASE_2_1_RECOVERY_REPORT.md),
[`TEST_REPORT.md`](TEST_REPORT.md), and
[`LIVE_VALIDATION_CHECKLIST.md`](LIVE_VALIDATION_CHECKLIST.md).

## 4. Exact execution path

### Exact command and executable

The exact PowerShell `command` string, including the full script body, is preserved in the session event log at
`C:\Users\ProPres\.copilot\session-state\ddfabb6c-dd42-4619-9390-fb7abc4811a6\events.jsonl`,
tool call `call_46cf2841b2a148cc95f166d4f39f06ea`. The script body is 16,423 UTF-8 bytes with SHA-256
`ebe6b9606ab067515b4b099d5110db782c2a4ce879924cd1f8bdc1bb24c55aa5`.
Its invocation envelope is:

```powershell
fnm env --shell powershell | Out-String | Invoke-Expression; fnm use 26.14.0 | Out-Null; @'
<the exact 373-line JavaScript ES module retained in the event record>
'@ | node --input-type=module -
```

The module imported these generated files from the repository working directory:

- `dist/client/osm-client.js`
- `dist/transport/tcp-client.js`
- `dist/protocol/compression.js`

It constructed `OsmClient` with a `TcpClient`, seeded the server/source registries using the prior UDP observation, supplied a no-network/no-op discovery object, and called `client.createSnapshot(serverUuid, sourceUuid, ...)`. That existing snapshot flow requests initial settings, measurement data, then final settings if earlier steps succeed. The intended sequence was `requestChanged`, `requestData`, `requestChanged`; the actual number attempted/completed is **unknown**.

The generated `dist` modules were imported directly. They were not hashed in the incident record, so the exact generated artifact identity cannot be independently established from preserved evidence. The tracked TypeScript sources inspected for this report are at the repository baseline above.

### Socket hook findings

- The script's `socketFactory` enforced the exact endpoint `192.168.2.68:49007`.
- It wrapped `socket.write`, saved `socket.write.bind(socket)` before replacing the method, validated the framed outbound JSON against only `requestChanged`/`requestData` and the specified source, then called the bound original method. No recursive write interception was found.
- It registered an additional `data` listener that did `Buffer.from(chunk)` and pushed the copy into an unbounded `responseChunks` array. The production TCP client separately registered its own `data` listener and copies the chunk before passing it to `FrameAccumulator`. This is a duplicate listener and adds copying/retention; it does not recursively emit `data`.
- It also retained request chunks in `requestChunks`, concatenating them for each outbound write. Requests are small and the production client writes one framed request buffer; no large request accumulation was evidenced.
- The primary production `TcpClient`, `FrameAccumulator`, and `qtDecompress` remained in use. The hook did not bypass their endpoint, frame, or per-call decompression checks.
- After successful snapshot acquisition, the script planned to concatenate each captured response, call `qtDecompress` again, call `inflateSync` separately without `maxOutputLength`, parse/retain the response, and write binary, decompressed JSON, and manifest files. Those actions occur after `createSnapshot` returns. The empty directory and absence of a snapshot are consistent with these post-snapshot actions not having run; no stage log makes this conclusive.
- No recursive event emission, repeated socket-method patching, or retry loop was found. The hook did not replace socket termination methods. It recorded `end`/`close`; the production client still destroyed the socket in its normal completion/error path.
- The script's final JSON report was the only planned terminal output. Because the process was stopped before the end, in-memory capture records and the exact request count were lost.

## 5. Memory allocation audit

| Operation | Allocation/limit behavior | Incident relevance |
|---|---|---|
| `FrameAccumulator.push` in [`framing.ts`](../src/protocol/framing.ts) | `Buffer.concat([this.buffer, chunk])` occurs before the 4-byte header and declared-size checks. The default per-frame compressed payload limit is 16 MiB, but there is no separate cumulative receive-byte budget, and each arriving chunk recopies the accumulated prefix. | **Probable contributor.** The server writes response data in chunks up to 32,767 bytes. If these arrive as roughly 32-KiB `data` events, a near-16-MiB frame causes about 512 concatenations and roughly 4 GiB of cumulative copying. This is modeled allocation traffic, not observed received size or resident memory. |
| Qt decompression in [`compression.ts`](../src/protocol/compression.ts) | Copies input with `Buffer.from`, reads the Qt prefix, rejects a declared output over 16 MiB, then calls `inflateSync` for each prefix length from zero through the full compressed payload. Each call has `maxOutputLength: 16 MiB`; there is no cap on call count, aggregate CPU, or aggregate transient allocation. | **Probable contributor.** For compressed length `C`, the loop may call inflation up to `C + 1` times, repeatedly reprocessing prefixes. No received `C` is known. |
| Production socket receive path in [`tcp-client.ts`](../src/transport/tcp-client.ts) | Copies each socket chunk with `Buffer.from(chunk)`, then passes it to the frame accumulator. The receive timeout is 10 seconds, but synchronous inflation/JSON work blocks the event loop and cannot be interrupted by that timer while executing. | Copies amplify the framing work; timeout is not a hard processing deadline. |
| Ephemeral capture listener | Copies every data chunk with `Buffer.from(chunk)` and retains copies in `responseChunks` until process exit. The array has no byte/count limit. | Adds a second data listener and unbounded retention. Under the production frame limit, ordinary complete responses would be bounded approximately by that frame size, but the hook has no independent cap and malformed/incomplete input behavior was not captured. |
| Post-snapshot capture verification | `Buffer.concat(responseChunks)` creates another contiguous copy; both concatenated response and decompressed buffer are retained on each capture record. A second `qtDecompress` repeats inflation, followed by separate uncapped `inflateSync`. | The second inflate and uncapped call are ordered after snapshot completion and are not evidenced as reached. |
| JSON parsing and normalization | `JSON.parse` operates on up to the decompressor's 16-MiB output limit, with no separate JSON-size/cardinality limit. [`osm-client.ts`](../src/client/osm-client.ts) retains raw response/rows and creates normalized frequency/time-domain arrays. Parsed JavaScript object/array memory can exceed the JSON byte size. | Possible amplification; response shape/size and completion stage are unknown. |
| Snapshot serialization | [`snapshot-store.ts`](../src/storage/snapshot-store.ts) calls `JSON.stringify(snapshot, null, 2)` with no output-size cap, then writes the resulting string. The snapshot contains raw and normalized measurement arrays. | Possible general risk. The recorded directory was empty; the store opens/creates the target before stringification, so the lack of a file is evidence against reaching this step, assuming the directory observation is accurate and no external cleanup occurred. |
| Fixture serialization and diagnostics | The script planned to retain binary frame bytes, decompressed bytes, parsed objects, snapshots, stats, and a final `JSON.stringify(reportData, null, 2)`. Disk writes used `writeFile` without an aggregate quota. | These operations follow snapshot completion and are not evidenced as reached. No standalone log or fixture was written. |
| Buffers and release | Production completion calls `socket.destroy()` and local variables become collectible when no longer referenced. The script's `captures` array retained its records and buffers until exit. No explicit memory-pressure handling or process supervision existed. | Cleanup/GC cannot be evaluated after forced termination; retained capture data would remain live during the whole acquisition. |

## 6. Native protocol verification

The repository pins upstream Open Sound Meter source commit `1e08de2322f5e8849e1ba39e1d3993187a7cc75c`, tag `v1.5.2`, documented in [`NETWORK_PROTOCOL.md`](../research/NETWORK_PROTOCOL.md). The relevant vendored sources are under `upstream/osm`.

| Question | Source evidence and conclusion |
|---|---|
| TCP request framing | OSM's TCP receiver reads a four-byte signed `qint32` little-endian payload length, then the payload. Requests are compact JSON framed by this length and are not qCompressed by the client. |
| TCP response framing | The server frames the qCompressed response with a four-byte little-endian signed `qint32`. The length counts the qCompressed byte array, including its Qt compression prefix, but excludes the outer four-byte header. |
| Signedness/upper bound | Upstream uses signed `qint32`, not an unsigned length. The positive wire-format range is at most `2,147,483,647` bytes; this is a type limit, **not** a safe or configured response maximum. The inspected native receiver reserves the declared amount and has no application-level maximum. |
| Qt payload format | The server calls Qt `qCompress` on the JSON response. The Qt format used by the client is a four-byte big-endian uncompressed-size prefix followed by zlib data. The OSM call site establishes use of `qCompress`; no native TCP bytes were captured to independently confirm the exact prefix in this incident. |
| Header includes compression prefix? | No. It is the size of the complete qCompressed byte array, so it includes the four-byte Qt prefix. |
| Chunking and termination | The native server writes response bytes in chunks up to 32,767 bytes, flushes, then calls `disconnectFromHost` after the response. This is source behavior, not an observed successful live response. |
| Plausible measurement sizes | For the native `Measurement` source, fast FFT modes 10–16 imply up to 65,536 time samples and, for Fast mode, half as many frequency bins (up to 32,768). Log mode builds 24 bins per octave over 11 octaves (264 bins). These are source-derived array counts, not a byte-size guarantee. The native server has no explicit response-size cap. |

The production client rejects negative/over-16-MiB outer payload lengths and over-16-MiB declared decompressed output, but only after receiving/copying data as described above. No live TCP frame was preserved, so compression correctness, declared-versus-actual length, response identity, peer termination, and trailing data were not verified in the incident.

## 7. Existing resource safeguard audit

| Resource | Existing behavior | Coverage |
|---|---|---|
| Compressed frame size | `FrameAccumulator` default maximum: 16 MiB per declared payload. | Checked after `Buffer.concat`; no independent total socket-byte limit. |
| Cumulative receive bytes | No separate cumulative byte/time budget. One response is expected, and the client rejects multiple/trailing frames. | Not a protection against allocation churn before frame validation. |
| Declared uncompressed size | Qt prefix rejected above 16 MiB before inflation. | Enforced per invocation. |
| Actual decompressed output | Each `inflateSync` call sets `maxOutputLength` to 16 MiB. | Per call only; repeated prefix calls remain unbounded in aggregate. |
| JSON input | No separate configured JSON limit; inherited upper bound is the decompressed-output limit. | No object-depth, row-count, or field-count limit. |
| Fixture capture | No production fixture capture limit. Ephemeral capture has unbounded chunk arrays and no disk quota. | Safeguards do not cover the temporary hook. |
| Snapshot output | No serialized snapshot byte limit. | `JSON.stringify` can allocate a large second representation. |
| Concurrent requests | No global `TcpClient` concurrency semaphore. The single `createSnapshot` flow is sequential. | No process-wide cap if multiple callers invoke the client. |
| Retries | No automatic retry in the inspected TCP client/snapshot flow. | One script invocation; actual request count remains unknown. |
| Request/socket timeout | Defaults are 10 seconds for request and socket inactivity. | Event-loop timers cannot preempt synchronous zlib or JSON work. |
| Shutdown timeout | The client calls `socket.destroy()` on completion/error; no separate graceful-shutdown deadline was configured. | No forced process deadline. |
| Process memory | No OS-enforced memory limit, external watchdog, or worker-process isolation. | Node/V8 heap settings alone would not cap all Buffer/native allocations. |

## 8. Existing test coverage and gaps

The existing test report records **67 automated tests across 16 files**. Those tests passed in the prior offline validation; they were not rerun during this forensic investigation.

Relevant existing coverage:

- [`compression.test.ts`](../tests/unit/compression.test.ts): small Qt/zlib fixtures and basic malformed/declared-size cases; no high-expansion resource test or bound on repeated inflation count/work.
- [`framing.test.ts`](../tests/unit/framing.test.ts): negative/oversized declared frames and fragmentation; no cumulative-allocation or pre-allocation bound assertion.
- [`tcp-safety.test.ts`](../tests/integration/tcp-safety.test.ts): fake-socket endpoint, read-only request, trailing-data, and timeout behaviors; does not execute the recovered capture hook.
- [`mock-osm-server.ts`](../src/tests/mock/mock-osm-server.ts): small mock measurement payload (48 frequency rows, 256 time rows); not representative of the source-derived maximum.

No existing test was found for oversized cumulative input, repeated prefix inflation, high-ratio expansion under process limits, repeated chunks/frames, nonterminating streams, event-listener/capture-array growth, memory accumulation across requests, fixture quotas, concurrent memory, or resource cleanup after memory-limit failure. The 67-test count does not establish protection for the recovered instrumentation path.

## 9. Root cause assessment

| Candidate | Classification | Evidence-based assessment |
|---|---|---|
| Repeated-prefix `inflateSync` in production `qtDecompress` | **PROBABLE contributor** | Confirmed code path is active in production response handling; it repeats zlib work for every prefix while bounding only each attempt's output. High CPU time is consistent with expensive repeated work. No response bytes or stack trace establish that this code was active at the time of the memory samples. |
| Per-chunk `Buffer.concat` in `FrameAccumulator` | **PROBABLE contributor** | Confirmed production path; concatenates before validation. Upstream writes in 32,767-byte chunks. A near-limit frame would cause multi-GiB cumulative copying by simple allocation-volume estimate. Actual frame size and chunk count are unknown. |
| Ephemeral copied-chunk capture listener/array | **POSSIBLE contributor** | Confirmed second `data` listener with copied chunks retained without its own limit. It increases memory use but, with normal single responses capped by production, alone is not demonstrated to explain 14.5 GB. |
| Parsing, normalization, or snapshot object retention | **POSSIBLE contributor** | These stages retain raw and normalized data and can amplify memory. No response or processing-stage record identifies whether they ran. |
| Snapshot `JSON.stringify` | **INSUFFICIENT EVIDENCE; less likely for this run** | It is unbounded, but the snapshot store creates a file before serializing. The output directory was reported empty, suggesting save was not reached. This depends on the accuracy of the directory observation and absence of external cleanup. |
| Hook's second decompression and uncapped direct `inflateSync` | **RULED OUT as a likely pre-snapshot cause; not observed** | Both are ordered after `createSnapshot` returns. The empty snapshot directory indicates that return is unlikely. No progress log proves the exact stage, so absolute exclusion is not possible. |
| Recursive write interception or recursive event emission | **RULED OUT** | The hook binds the original `socket.write` before replacing it and calls that saved function; no event emission override exists. |
| Retry loop | **RULED OUT** | No retry loop exists in the recovered script or inspected snapshot flow. |
| Native OSM server sent an oversized/corrupt response | **INSUFFICIENT EVIDENCE** | No response bytes or byte count were saved. The native server's lack of a response cap is a protocol risk, not evidence of what it sent. |
| Exact incident root cause | **INSUFFICIENT EVIDENCE** | No raw frame, stage log, stack trace, continuous memory trace, or completed request record survived. Do not attribute the incident to OSM or a single client function as a confirmed cause. |

## 10. Proposed targeted fixes (not implemented)

Prioritize the smallest safeguards that address the confirmed unbounded work and copies:

1. **Replace repeated-prefix decompression** with a single bounded streaming zlib operation that reports consumed input, enforces declared and actual output limits, and rejects trailing bytes. Do not loop over every prefix.
2. **Bound receive bytes before copying.** Validate header as soon as four bytes are available; maintain a per-response byte counter and reject once the allowed frame size is exceeded. Use a chunk queue or bounded buffer strategy that avoids copying all prior bytes on every socket event.
3. **Put capture behind a separate, bounded recorder.** Do not retain duplicate chunks in an unbounded array. Stream raw bytes to a quota-limited file or use one bounded buffer, keep one response per request, and avoid re-decompressing/re-serializing already-validated data.
4. **Separate settings retrieval from snapshot/data retrieval.** First perform one `requestChanged`; do not request data or save a combined snapshot until settings and GUI comparison are reviewed and separately approved.
5. **Add row and serialization bounds.** Enforce source-appropriate frequency/time row maxima and a maximum JSON payload. Avoid unconstrained `JSON.stringify` for large snapshots; fail explicitly if the bounded representation would exceed the approved size.
6. **Use an external Windows Job Object and wall-clock supervisor** for any live validation. Set a hard per-process committed-memory limit; observe private bytes and working set externally. V8 heap limits alone do not constrain all Node Buffers/native allocations.
7. **Fail closed.** Any frame/decompression/capture cap, timeout, identity mismatch, or unexpected termination ends the run; no automatic retry.

Provisional limits for a future, offline-tested implementation:

| Scope | Provisional cap | Rationale |
|---|---:|---|
| `requestChanged` compressed and decompressed payload | 1 MiB each | Settings metadata should be small; ample headroom over normal property JSON while bounding malformed responses. |
| `requestData` compressed and decompressed payload | 10 MiB each | Allows headroom for the source-derived maximum of 32,768 frequency rows and 65,536 time rows, including JSON numeric formatting; confirm with bounded generated fixtures before live use. |
| Frequency/time rows for native `Measurement` | 32,768 / 65,536 | Source-derived Fast FFT16 bounds; Log mode has 264 frequency bins. Reject mismatches rather than silently truncating. |
| Total raw fixture bytes | 16 MiB | Three response frames with 10/1/1 MiB caps plus outer headers. Stream to disk and enforce aggregate quota before write. |
| Snapshot file | 16 MiB | Separate cap for raw+normalized data and metadata; confirm against largest offline fixture. |
| Process memory | 512 MiB hard committed-memory limit in a Windows Job Object | Large headroom above payload limits while providing an OS-enforced stop independent of V8 heap. If a valid offline fixture exceeds it, investigate before raising. |
| Per-run wall clock | 30 seconds, enforced externally | Includes synchronous processing that cannot be interrupted by Node timers. |

These are conservative **proposals**, not existing limits and not yet validated against a native fixture. Do not use them for a live request until offline tests demonstrate behavior and an operator approves the recovery plan.

## 11. Proposed regression tests

1. Feed the decompressor valid, truncated, trailing-data, and high-expansion payloads; assert one bounded decompression pass, exact size checks, and prompt rejection without allocating beyond the configured output cap.
2. Feed `FrameAccumulator` fragmented headers, many small chunks, a declared oversized frame, cumulative bytes over the cap, and bytes beyond a complete frame. Assert rejection before copying/retaining data beyond the configured budget.
3. Verify that maximum native `Measurement` row counts are accepted and the next row is rejected; include Fast FFT16 and Log mode shapes.
4. Exercise a bounded recorder with fragmented socket data, oversized input, socket errors, and peer termination. Assert no duplicate/unbounded retention, one frame only, and cleanup on every failure path.
5. Run the exact capture behavior against the mock server in an isolated child process with a Windows Job Object memory cap and external timeout. Assert request count/type, no extra endpoint, and cleanup. Use bounded synthetic payloads; do not intentionally approach gigabytes.
6. Test single-request concurrency or enforce a semaphore, then verify resource use across sequential requests remains bounded.
7. Test snapshot/fixture size limits before persistence and confirm a rejected snapshot leaves no partial file.

## 12. Proposed resource-bounded validation procedure

This procedure is a proposal only; no step below was run during this investigation.

1. **Offline first:** use the existing mock server on loopback only. Exercise the tested production transport with ordinary and source-maximum-shaped bounded responses. The mock currently emits small arrays, so add a test-only configurable fixture only after recovery approval. Capture process metrics externally and enforce a Windows Job Object memory cap plus a 30-second watchdog. Keep all generated data below the proposed 10-MiB payload limit.
2. **Settings-only live stage, after fresh authorization:** create a new isolated child process under the Job Object. Allow exactly `192.168.2.68:49007`, issue one `requestChanged` for the identified source, and do not call `createSnapshot` or request measurement data. Use the fixed 1-MiB frame/output limits, a 30-second external deadline, one request, no retries, and a bounded raw-frame recorder. Save stage timestamps and memory metrics externally.
3. **Review and stop:** validate frame length, decompression, JSON shape, source UUID, peer close, and no trailing data; preserve the bounded raw response and its hash. Compare settings to the OSM GUI with the operator. Stop and report discrepancies; do not make settings changes.
4. **Separate data authorization:** request `requestData` only after a separate operator approval. Use the 10-MiB compressed/decompressed caps and row bounds. Do not interpret idle/unexcited values as an acoustic measurement.
5. **Cleanup verification:** in a supervising process, record child exit code, endpoint allowlist, job memory peak, timeout status, socket close, output sizes, and directory contents. Any cap/timeout/protocol error terminates the child and ends the run; do not retry automatically.

The OS process limit is required because `Buffer` backing stores and native zlib allocations may not be constrained by `--max-old-space-size`.

## 13. Remaining uncertainties

- Exact request count, request currently being processed, and last completed step.
- Whether a TCP connection completed and how many bytes, chunks, or frames were received.
- Whether the memory spike occurred in frame accumulation, decompression, parsing, normalization, snapshot construction, or another stage.
- Whether the 16-MiB configured limits were the values present in the imported `dist` build at incident time; the bundle was not hashed.
- The source and purpose of UDP endpoint `0.0.0.0:51607`.
- Peak private bytes/commit, allocation profile, GC behavior, and whether the process was approaching system-wide memory pressure.
- Actual native response size, compression ratio, property values, data arrays, and acoustic validity.
- Whether a snapshot write was attempted and whether the empty-directory observation was made before or after any external cleanup.

## 14. Git workspace status

At the investigation baseline, the repository was on `main` at `8e1c18ee558eaf3930fd778492a2b4647621baad`, tracking `origin/main`. Tracked files were clean. The three Phase 3A reports listed above were untracked; this incident report is also a new untracked documentation file. No production source, test, or dependency file was modified during this forensic investigation. No dependency was installed and no validation command was run in this phase.

## 15. Safety verification

- No live Open Sound Meter TCP or UDP connection was opened during this investigation.
- No X32 communication, generator activation, test signal, equipment setting change, or acoustic tuning occurred.
- No live failure injection, network scan, or Phase 3B work occurred.
- The original Phase 3A attempt was made only after the session record's operator safety reconfirmation and explicit read-only endpoint/request authorization. The process was stopped; no retry followed.
- No TCP connection remained after the incident. A later socket query showed no TCP endpoint for the process at that observation time; it does not prove the full earlier connection history.
- Stop point: Phase 3A.1 investigation report only. Do not implement recovery changes or resume live validation until this report is reviewed and explicit approval is given.
