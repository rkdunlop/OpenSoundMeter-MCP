# Phase 3 Live Read-Only Validation Checklist

This checklist is for a separate, written, immediate approval to connect to live Open Sound Meter and to perform read-only protocol validation only.

Do not execute this checklist merely because it exists. Live equipment interaction requires explicit approval from the equipment/operator owner.

## Authorization Gate

- [ ] Written approval obtained for the specific OSM host and IP address
- [ ] Written approval obtained for the specific TCP port
- [ ] Exact network interface and VLAN identified
- [ ] Operator present and monitoring audio equipment
- [ ] Independent physical audio/hardware shutdown control available
- [ ] Signal generator verified off by the operator
- [ ] OSM host and source to validate identified
- [ ] Native server version and commit/tag recorded
- [ ] Native physical signal generator confirmed off
- [ ] Native remote generator control confirmed disabled
- [ ] Snapshot output directory identified
- [ ] Date/time and operator name recorded
- [ ] Firewall rules and endpoint allowlist reviewed

## Forbidden Operations

Do not execute any of the following:

- [ ] `update`
- [ ] `command`
- [ ] `store`
- [ ] `resetAverage`
- [ ] `applyAutoGain`
- [ ] Any generator update or generator command
- [ ] OSM setting changes
- [ ] X32 setting changes
- [ ] Amplifier or DSP setting changes
- [ ] Filter, gain, delay, or routing changes
- [ ] Automatic tuning or optimization

Stop immediately if an unexpected packet, native error, setting change, audio condition, or generator activation is observed.

## Pre-Connection Verification

- [ ] Confirm no public internet route is involved
- [ ] Separate passive UDP discovery from approved TCP access
- [ ] Confirm Windows Firewall is on
- [ ] Confirm only the approved AV interface can reach the peer
- [ ] Confirm peer IP, TCP port, server UUID, hostname, and application version
- [ ] Confirm server UUID is not being treated as authentication
- [ ] Confirm endpoint is included in the `approvedEndpoints` allowlist
- [ ] Confirm live CLI uses `--live`
- [ ] Confirm client version is the reviewed Phase 2 build
- [ ] Confirm read-only enforcement tests pass
- [ ] Confirm mock isolation tests pass
- [ ] Confirm no write configuration flag exists

## UDP Discovery

- [ ] Select and record the network interface
- [ ] Start UDP listener without sending discovery packets
- [ ] Record `hello` receive timestamp
- [ ] Record sender IP and sender port
- [ ] Record advertised TCP host/port
- [ ] Record server UUID and application version
- [ ] Record source UUIDs and object names
- [ ] Verify server UUID/source UUID separation
- [ ] Verify one hello per discovered server
- [ ] Verify duplicate hello handling
- [ ] Verify stale-server expiration behavior
- [ ] Verify unexpected endpoint advertisement handling
- [ ] Verify conflicting endpoint advertisement detection
- [ ] Confirm the configured expiration threshold and automatic disconnected transition
- [ ] Confirm server history is retained and disconnected sources are not reported as available
- [ ] Verify source recovery after a valid hello resumes
- [ ] Verify `added` notifications are provisional until reconciled by hello inventory
- [ ] Verify source-change/removal notifications are associated with the correct server and source UUID

Passive discovery may be used only after explicit approval. It must not create a TCP connection and must not
change any OSM or audio setting.

## Approved TCP Connection

- [ ] Verify exact approved IP and port
- [ ] Verify connection timeout behavior
- [ ] Verify request timeout behavior
- [ ] Verify no automatic retry is used
- [ ] Capture request start timestamp
- [ ] Send only `requestChanged`
- [ ] Record settings response receipt timestamp
- [ ] Verify request JSON contains no write fields
- [ ] Capture next request start timestamp
- [ ] Send only `requestData`
- [ ] Record measurement response receipt timestamp
- [ ] Verify source UUID is expected
- [ ] Verify native response version
- [ ] Verify native response is compact JSON after decompression
- [ ] Verify payload lengths and resource limits
- [ ] Confirm the native server closes the connection after its response
- [ ] Confirm the client rejects a second frame or trailing data received before peer termination
- [ ] Confirm waiting for peer termination remains bounded by the request timeout
- [ ] Record that data arriving only after the client has closed the connection cannot be detected

## Native `requestChanged` Validation

- [ ] Record source name
- [ ] Record source UUID
- [ ] Record object name
- [ ] Record active state
- [ ] Record sample rate
- [ ] Record FFT mode
- [ ] Record measurement and reference channels
- [ ] Record averaging, window, delay, estimated delay, and estimated delta
- [ ] Record polarity, gain, offset, and calibration metadata if present
- [ ] Preserve exact native names, including `dataChanel` and `referenceChanel`
- [ ] Compare normalized aliases only with explicit source properties
- [ ] Record unsupported or omitted property types
- [ ] Record settings changes between separate requests

## Native `requestData` Validation

- [ ] Record response array length
- [ ] Verify each five-column row is present
- [ ] Record frequency column and compare known live UI values
- [ ] Verify frequency is Hz
- [ ] Verify magnitude field 2 is linear rather than dB
- [ ] Compare UI dB conversion using `20 * log10(linearMagnitude)`
- [ ] Verify phase field 3 is radians
- [ ] Convert radians to degrees only as a displayed normalized field
- [ ] Verify coherence is numeric and in-range where possible
- [ ] Record missing, null, negative, non-finite, or duplicate bins
- [ ] Record non-monotonic frequencies
- [ ] Record time array length
- [ ] Verify time is milliseconds
- [ ] Preserve raw impulse amplitude
- [ ] Do not label impulse amplitude as calibrated
- [ ] Record no capture timestamp or sequence

## Level Notifications

- [ ] Capture `levels` notification
- [ ] Record local receipt timestamp
- [ ] Record source UUID
- [ ] Record server UUID
- [ ] Verify A/B/C/Z curves
- [ ] Verify Fast/Slow time constants
- [ ] Preserve raw values
- [ ] Keep calibration status unknown unless verified
- [ ] Do not label values dB SPL

## Freshness and Consistency

- [ ] Record server hello timestamp
- [ ] Record source notification timestamp
- [ ] Record readyRead timestamp
- [ ] Record settings request start
- [ ] Record settings response receipt
- [ ] Record measurement request start
- [ ] Record measurement response receipt
- [ ] Record snapshot completion
- [ ] Record retrieval time span
- [ ] Confirm capture time remains unknown
- [ ] Confirm recent activity is not claimed as capture time
- [ ] Check settings changes during acquisition
- [ ] Mark snapshot potentially inconsistent if settings changed
- [ ] Compare inactive and stored source behavior
- [ ] Observe whether unchanged arrays are returned
- [ ] Observe whether TCP response arrays remain stale after inactivity

## Native Compression Validation

- [ ] Capture a real qCompress response as an independent fixture
- [ ] Verify the four-byte outer size is little-endian signed 32-bit
- [ ] Verify negative outer lengths are rejected
- [ ] Verify fragmented outer headers
- [ ] Verify fragmented payloads
- [ ] Verify four-byte Qt uncompressed-size prefix byte order
- [ ] Verify the prefix length against decompressed output
- [ ] Verify zlib compatibility
- [ ] Verify empty response behavior
- [ ] Verify connection termination
- [ ] Test oversized and malformed responses only in isolated mock conditions
- [ ] Restrict forced fragmentation and failure injection to mock environments
- [ ] Distinguish normal server connection closure from deliberately induced failures

## Graphical UI Comparison

- [ ] Compare source name and UUID
- [ ] Compare active state
- [ ] Compare sample rate
- [ ] Compare FFT mode
- [ ] Compare channel selections
- [ ] Compare one magnitude point
- [ ] Compare phase and coherence display
- [ ] Compare impulse time/value
- [ ] Compare level Fast/Slow values
- [ ] Record any mismatch without assuming UI or protocol is wrong

## Rejection and Safety Tests

In mock or live-disabled test contexts:

- [ ] Reject `update`
- [ ] Reject `command`
- [ ] Reject `store`
- [ ] Reject `resetAverage`
- [ ] Reject `applyAutoGain`
- [ ] Reject generator modifications
- [ ] Reject unknown requests
- [ ] Reject unapproved IP
- [ ] Reject unapproved TCP port
- [ ] Verify snapshot storage does not invoke native `store`
- [ ] Verify public client cannot bypass read-only enforcement
- [ ] Exercise endpoint allowlist cases for approved/unapproved IP and TCP-port combinations
- [ ] Verify added notifications do not automatically contact a new endpoint
- [ ] Verify conflicting-origin notifications cannot redirect an approved endpoint
- [ ] Exercise fragmented responses, multiple frames, partial trailing headers/payloads, and normal peer termination

## Failure and Shutdown Checks

- [ ] Stop hello traffic and verify stale/disconnected indicators
- [ ] Stop TCP mock/server and verify timeout behavior
- [ ] Verify malformed JSON handling
- [ ] Verify source-not-found handling
- [ ] Verify invalid compression handling
- [ ] Verify connection closure handling
- [ ] Physically stop/disable the audio test signal through approved hardware controls
- [ ] Confirm generator remains off
- [ ] Confirm no native setting changed
- [ ] Disconnect network listener
- [ ] Archive timestamped observations

## Exit Conditions

Stop and obtain further approval if:

- Any write method is accidentally generated or transmitted
- Generator state changes or becomes uncertain
- Audio output is unsafe or unexpected
- Native setting state differs from the pre-run state
- The endpoint cannot be independently verified
- The peer IP differs from the approved allowlist
- Network behavior is inconsistent or degraded
- Any calibration or acoustic validity cannot be established

## Calibration and Test-Signal Boundaries

- [ ] Basic protocol validation may proceed while calibration status remains unknown
- [ ] Never claim calibrated dB SPL without independent microphone/SPL calibration verification
- [ ] Never provide acoustic tuning recommendations from uncalibrated or protocol-only observations
- [ ] Separate electrical loopback validation from acoustic PA measurements
- [ ] Obtain separate authorization before introducing any test signal
- [ ] Verify the generator and remote generator control remain disabled

## Phase 3 Completion Gate

Live validation is complete only after:

- [ ] Approval record is attached
- [ ] Native version is documented
- [ ] Read-only observations are recorded
- [ ] Settings and data arrays are preserved
- [ ] Acquisition timestamps are recorded
- [ ] Capture-time limitations are recorded
- [ ] Calibration remains unknown unless verified
- [ ] Snapshot consistency status is recorded
- [ ] No live setting or generator state changed
- [ ] Independent shutdown was available and verified

The checklist is not authorization. Live validation remains unperformed and requires separate written approval
for the exact host, port, interface, and equipment context. Malformed, oversized, fragmentation, and
failure-injection cases remain restricted to isolated mock/loopback tests.
