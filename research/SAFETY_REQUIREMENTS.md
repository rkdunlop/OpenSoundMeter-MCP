# Safety Requirements

## Safety principles

1. Read-only operation is the default and initial deliverable.
2. State-changing authorization is explicit and revocable.
3. Generator activation has an independent authorization role.
4. Native OSM state is never changed by discovery or measurement retrieval.
5. No automatic EQ, gain, delay, crossover, limiter, or amplifier attenuation.
6. Generator shutdown is always accessible.
7. Every write has an audit record.
8. No autonomous sound-system tuning.

## Native OSM safeguards

Verified in source:

- Remote generator control is disabled unless `Server::generatorEnable()` is true.
- The remote generator UUID must match the native generator UUID.
- `setType()` rejects out-of-range source types.
- TCP keepalive and timeout exist, but they do not implement authorization.
- `field=="active"` and `field=="objectName"` are excluded from generic updates.
- Unknown properties are ignored.
- Device-error handling in the generator disables the native enabled state.

Missing or weak native safeguards:

- No authentication or encryption.
- No native TCP write authorization.
- No source-property allowlist/range clamp; generic property writes depend on Qt property behavior.
- No native gain range clamp found for generator gain.
- No native disconnect shutdown of the generator.
- No confirmation for `applyAutoGain`.
- No native audit log for remote writes.
- No native per-client generator ownership.

Evidence: `src/remote/server.cpp:145-154,233-267,302-337`; `src/generator/generatorthread.cpp:109-117,122-158`.

## MCP safeguards

An MCP implementation must enforce:

- separate read, write, and generator authorization roles
- explicit human approval for every state-changing tool call
- separate confirmation for generator enable
- configurable maximum absolute generator gain
- configurable allowed generator types
- configurable allowed output channels/device IDs if exposed in future
- deny unknown source/property names
- generator emergency stop tool
- watchdog that performs emergency stop if disconnected or if the health heartbeat is lost
- stale-data rejection before commands based on measurement snapshots
- audit logs containing user/agent ID, server/source, before/after state, timestamp, approval, result

Read-only tools must not perform a write merely as an initialization side effect.

## Generator safety

The native remote model exposes:

- `enabled`
- `type`
- `frequency`
- `startFrequency`
- `endFrequency`
- `gain`
- `duration`

Unknown native ranges and gain limits are not documented by source. The MCP must therefore use conservative, administrator-configured limits and should not rely on native Qt ranges.

Required preconditions for future generator activation:

1. target server/source is known and healthy
2. native remote generator gate is advertised as enabled
3. output device and channels are explicitly acknowledged
4. gain is within configured limit
5. human approval has been captured
6. emergency stop is registered

After activation, the MCP must maintain periodic health checks and cease control if the server is stale or a TCP/UDP fault occurs.

## Measurement safety

Before recommendations or writes:

- verify source UUID and server identity
- require fresh `sourceData` or user acknowledgment of stale data
- verify array length and finite values
- include receive time and source state
- never treat missing values as zero
- reject automation if coherence or validity is unknown

Because source data contains no native timestamp or validity marker, an MCP must define local freshness and refuse or flag stale measurements.

## Prohibited actions

The MCP must not autonomously:

- set amplifier attenuation
- adjust EQ or filters
- change crossover or limiter parameters
- change channel polarity or delay
- apply auto-gain
- enable a generator
- save or modify stored measurements
- tune or optimize a sound system

Human approval is required before recommended settings are applied.
