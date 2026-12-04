# Remote API Reference

This is source-derived documentation for the Open Sound Meter (OSM) remote API at repository commit `1e08de2322f5e8849e1ba39e1d3993187a7cc75c` (`master`, also tagged `v1.5.2`). It is not an independent protocol specification.

## Authentication and authorization

No authentication, authorization, TLS, or client identity validation is implemented. The TCP callback uses the peer address only as a parameter and does not enforce it. The only native generator gate is `Server::generatorEnable()`; it is separate from `Generator::enabled()` and must be enabled in OSM. Source UUID lookup and the allowed property/command names are the only dispatch restrictions.

Supporting evidence:

- `src/remote/server.cpp:145-277`
- `src/remote/network.cpp:84-150`
- `src/remote/server.h:32-57`

## Discovery and notification messages

All discovery and multicast notifications are compact JSON datagrams over UDP.

### `hello`

Sent every second while remote server mode is active.

```json
{
  "api":"Open Sound Meter",
  "version":"<APP_GIT_VERSION>",
  "host":"<local hostname>",
  "message":"hello",
  "uuid":"<server UUID>",
  "time":"<Qt ISO time>",
  "port":49007,
  "multicast":"239.255.42.42",
  "sources":[{"uuid":"<source UUID>","objectName":"Measurement"}],
  "generator":"<generator UUID>|disable"
}
```

The broadcast may arrive with the sender's source port; clients ignore `senderPort` in `processData()`. A hello with `"generator":"disable"` means remote generator control is unavailable.

Evidence: `src/remote/server.cpp:280-325`, `src/remote/remoteclient.cpp:183-250`.

### Source notifications

```json
{
  "api":"Open Sound Meter",
  "version":"<APP_GIT_VERSION>",
  "host":"<host>",
  "message":"added|removed|changed|readyRead|levels|generator_changed",
  "source":"<source UUID>",
  "objectName":"<source class object name>",
  "data":{},
  "uuid":"<server UUID>",
  "time":"<HH:mm:ss>"
}
```

`levels.data` is an object keyed by weighting curve (`A`, `B`, `C`, `Z`) and Fast/Slow time constants:

```json
{"Z":{"Fast":-42.1,"Slow":-41.8},"A":{"Fast":-44.0,"Slow":-43.7}}
```

Evidence: `src/remote/server.cpp:54-92,327-342`; `src/abstract/source.cpp:82-104`; `src/math/weighting.cpp:16-24`; `src/math/meter.h:16-31`.

## TCP request envelope

Every TCP request is a compact JSON object:

```json
{
  "name":"<client name>",
  "version":"<APP_GIT_VERSION>",
  "message":"requestChanged|update|requestData|command",
  "uuid":"<target source or generator UUID>",
  "objectName":"<target object name>",
  "data":{}
}
```

The official client sends `"name":"Open Sound Meter"`.

Evidence: `src/remote/remoteclient.cpp:281-330`.

## `requestChanged`

Request: send the envelope with `message:"requestChanged"`.

Response:

- `api`: `"Open Sound Meter"`
- `version`: application git version
- `message`: `"sourceSettings"`
- `uuid`: target UUID
- property names and values for the target object's Qt meta-properties
- for a `Source::Group`, `"sources"`: array of `{uuid, objectName}`

Supported property serialization:

| Qt type | JSON type |
|---|---|
| Bool | boolean |
| UInt/Int/Long | integer |
| Float/Double | number |
| String | string |
| Color | `{red, green, blue, alpha}` integers |
| UserType | integer |

Other property types are omitted. `active` is included by this property loop but the server separately writes `active` in the response; `objectName` is omitted only by the client parser.

Evidence: `src/remote/server.cpp:166-231`; `src/remote/remoteclient.cpp:204-278`.

## `update`

Request: `"data"` is an object containing one or more property names and values.

Response:

```json
{"api":"Open Sound Meter","version":"<version>","message":"updated","uuid":"<uuid>"}
```

The server writes fields that exist in the target Qt meta-object. It explicitly ignores `objectName` and `active`. Unknown fields and unsupported types are ignored. No ranges or native confirmation are attached to this generic property mechanism.

Evidence: `src/remote/server.cpp:233-267`.

## `requestData`

Request the current frequency-domain and time-domain arrays.

Response:

```json
{
  "api":"Open Sound Meter",
  "version":"<version>",
  "message":"sourceData",
  "uuid":"<source UUID>",
  "ftdata":[
    [frequencyHz, module, magnitudeRaw, phaseArgRadians, coherence]
  ],
  "timeData":[
    [impulseTimeMs, impulseValue]
  ]
}
```

For each frequency row:

1. `frequency`: Hz
2. `module`: source-specific module value
3. `magnitudeRaw`: linear magnitude; raw, not dB
4. `phase`: argument in radians
5. `coherence`: 0 to 1 in normal valid operation, but no remote validity flag

The implementation contains optional peak and mean-squared values at indices 5 and 6, but they are commented out and not sent in the current server. The client can accept them but receives none from this implementation.

For each time row:

1. `time`: milliseconds
2. `value`: real component of the impulse response

No timestamp, sequence number, sample rate, units for `module`/`impulseValue`, or freshness field is included.

Evidence: `src/remote/server.cpp:269-300`; `src/remote/remoteclient.cpp:252-270`; `src/remote/item.cpp:113-150`; `src/abstract/data.h:25-61`.

## `command`

Request:

```json
{
  "message":"command",
  "uuid":"<source UUID>",
  "objectName":"<source object name>",
  "data":{
    "name":"<invokable Qt method>",
    "argType":"float",
    "argValue":<number>
  }
}
```

Only a float argument is implemented. The server uses `QMetaObject::invokeMethod()` as queued and does not verify result or return a command-specific success response.

Verified commands issued by the official client:

| Command | Target | Argument | Effect |
|---|---|---|---|
| `store` | any source | none | Calls `SourceList::storeItem(source)` |
| `resetAverage` | MeasurementItem | none | Invokes native measurement reset |
| `applyAutoGain` | MeasurementItem | float reference | Invokes native automatic gain |

Evidence: `src/remote/server.cpp:302-337`; `src/remote/remoteclient.cpp:124-142,148-164`; `src/remote/items/measurementitem.cpp:31-48`.

Generic commands of the form `"name":"<name>"` are technically accepted if the source is found, are not in `field == "store"`, and are invokable in the Qt meta-object. There is no authoritative allowlist, so only commands backed by known source implementations should be treated as API. `store` is verified.

## Errors

The TCP callback returns an empty byte array for malformed JSON, missing source list, or unsupported message branches. If no source or allowed generator is found, it returns:

```json
{"api":"Open Sound Meter","version":"<version>","message":"error","string":"source not found"}
```

UDP parsing silently ignores invalid JSON. There are no structured TCP error codes.

## Remotely exposed property inventory

Properties differ by source class. The server exposes every Qt meta-property not excluded by revision handling where that class is locally selected. The following are the verified remote source properties.

### Common source properties

`name`, `color`, `active`, `sampleRate`, `uuid`, `cloneable`.

Evidence: `src/abstract/source.h:31-42`; `src/remote/server.cpp:166-209`.

### Measurement properties

`polarity`, `gain`, `offset`, `dataChanel`, `referenceChanel`, `delay`, `average`, `mode`, `averageType`, `filtersFrequency`, `window`, `estimated`, `estimatedDelta`, `inputFilter`, plus class-specific availability and calibration properties. `deviceId`, `level`, `referenceLevel`, `measurementPeak`, `referencePeak` are excluded from notifications by `NO_API_REVISION` in the source metadata, although generic `requestChanged` may inspect the meta-object and may encounter them; use of them as a stable API is unverified.

Evidence: `src/source/measurement.h:37-74,91-103`; `src/meta/metabase.h:16-18`.

### Stored source properties

`notes`, `polarity`, `inverse`, `ignoreCoherence`, `gain`, `delay`.

Evidence: `src/source/stored.h:25-36`; `src/remote/items/storeditem.h:24-36`.

### Group properties

`size`, `sourceList`, and common source properties. The source list is not sent as JSON by generic property serialization, but group membership is sent through the `"sources"` array.

Evidence: `src/source/group.h:25-38`; `src/remote/server.cpp:213-229`.

### Generator properties

When remote generator control is enabled and the UUID matches, `enabled`, `type`, `frequency`, `startFrequency`, `endFrequency`, `gain`, `duration` are writable through the generic `update` message. The native server's generator object also has `deviceId`, `channels`, `evenPolarity`, and `types`, but the remote generator model omits them. These omitted properties are verified as unsupported by the remote model, not merely undocumented.

Evidence: `src/remote/generatorremote.h:28-52`; `src/generator/generator.h:34-58`; `src/remote/server.cpp:145-154,233-267`.

### Generator types

The native generator initializes, in order:

1. Pink noise
2. White noise
3. Sine
4. Sinusoidal sweep
5. Music noise
6. Burst noise
7. MLS+
8. Brown noise
9. Sinusoidal burst

`type` is an integer index. `setType()` rejects indices greater than or equal to `m_sources.size()`. There is no native gain range clamp found.

Evidence: `src/generator/generatorthread.cpp:72-82,109-117,194-201`.
