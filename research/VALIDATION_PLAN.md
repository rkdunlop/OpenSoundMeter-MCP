# Validation Plan

## Live-test rule

Live tests require explicit written approval immediately before execution. No live test may alter generator state or audio equipment settings. The initial validation suite is offline/mock-only.

## 1. Offline protocol parsing

- Fixtures for valid `hello`, `levels`, `added`, `removed`, `changed`, `sourceSettings`, `sourceData`, `error`, and `updated`.
- Verify malformed JSON is ignored by UDP parser.
- Verify little-endian size headers.
- Verify qCompressed/uncompressed response round trip.
- Verify payload size mismatch and truncated header behavior.
- Verify source IDs containing braces and hyphens.

## 2. Mock server

Implement a UDP/TCP mock:

- bind 49007 or configurable test port
- send hello at 1-second interval
- advertise one Measurement and one Stored source
- advertise generator enabled/disabled
- return sourceSettings for `requestChanged`
- return 5-column ftdata and 2-column timeData
- support generic update and commands
- simulate 10-second timeout, disconnect, malformed JSON, and source-not-found

## 3. Network discovery

- Verify multicast membership on `239.255.42.42:49007`.
- Verify multicast TTL behavior.
- Verify hello parsing and server UUID deduplication.
- Verify manual host/port override.
- Verify no cross-network false discovery.
- Verify source add/remove notifications.

## 4. Read-only live connection

Requires approval. Steps:

1. confirm generator remains disabled
2. bind UDP listener
3. record hello packets
4. select one source
5. call `requestChanged`
6. call `requestData`
7. inspect receive timestamps
8. compare with UI

No `update` or `command` calls are permitted.

## 5. Measurement retrieval

- Verify row count is stable and matches UI FFT mode.
- Verify frequency column is in Hz.
- Verify magnitude is linear and phase is radians.
- Verify coherence range and missing/edge behavior.
- Verify time column is in ms.
- Verify multiple rapid reads do not change source settings.

## 6. Graphical UI comparison

For approved live test only:

- compare source name and UUID
- compare active state
- compare selected FFT mode and channel indices
- compare an FFT magnitude point and UI plot
- compare phase and coherence plots
- compare impulse time/value
- compare level Fast/Slow values

## 7. Measurement accuracy

- Use known offline synthetic data for bin and phase calculations.
- Compare raw linear magnitude and UI dB conversion.
- Use the electrical loopback and approved known source for live validation.
- Record sample rate and FFT mode.
- Do not claim physical accuracy from protocol-only evidence.

## 8. Connection loss

- stop multicast listener
- stop TCP mock
- trigger 10-second timeout
- stop hello server
- verify stale/error indicators
- verify no generator state write occurs

## 9. Malformed messages

- invalid JSON
- wrong `api`
- missing source UUID
- invalid UUID
- extra/missing ftdata columns
- nonnumeric values
- compressed payload with wrong size
- truncated TCP payload
- response after disconnect

## 10. Version compatibility

Test against:

- commit `1e08de...`
- latest stable tag `v1.5.2`
- any later approved OSM build

Compare message fields, property names, object names, source object names, and response compression.

## Acceptance gates

- no live settings changed
- no unannounced UDP/TCP traffic beyond listener/request
- stale and malformed data explicitly flagged
- 100% read-only tool paths avoid write endpoints
- all write tools absent or capability-disabled
