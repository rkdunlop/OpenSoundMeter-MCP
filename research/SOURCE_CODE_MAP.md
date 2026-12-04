# Source Code Map

## Remote network

| File | Purpose |
|---|---|
| `src/remote/network.h` | Port 49007, multicast address, UDP/TCP abstractions and callbacks |
| `src/remote/network.cpp` | UDP bind/join/send/receive, TCP server/client lifecycle, qCompress framing |
| `src/remote/tcpreciever.h` | TCP timeout and little-endian header declaration |
| `src/remote/tcpreciever.cpp` | Header decode and payload accumulation |
| `src/remote/server.h/.cpp` | Remote server property/notification/command dispatch |
| `src/remote/remoteclient.h/.cpp` | Official UDP discovery, TCP requests, source/generator remote models |

## Remote source models

| File | Purpose |
|---|---|
| `src/remote/item.h/.cpp` | Generic remote source, arrays, state/error/freshness model |
| `src/remote/items/measurementitem.h/.cpp` | Remote measurement properties and commands |
| `src/remote/items/storeditem.h/.cpp` | Remote stored-source properties |
| `src/remote/items/groupitem.h/.cpp` | Remote source-group membership model |
| `src/remote/generatorremote.h/.cpp` | Remote generator property model and state timeout |

## Application sources

| File | Purpose |
|---|---|
| `src/abstract/source.h/.cpp` | Common source properties and levels JSON |
| `src/abstract/data.h/.cpp` | Frequency/time data structures and getters |
| `src/abstract/levelsdata.h/.cpp` | Weighting/time level storage keys |
| `src/source/measurement.h/.cpp` | Measurement pipeline, channels, averaging, calibration, delay |
| `src/source/stored.h/.cpp` | Stored measurement data and export/save methods |
| `src/source/group.h/.cpp` | Source groups |
| `src/sourcelist.h/.cpp` | Source registration, lookup, add/remove/store |

## Metadata and processing

| File | Purpose |
|---|---|
| `src/meta/metameasurement.h/.cpp` | Measurement enums, defaults, gain/offset conversion |
| `src/meta/metastored.h/.cpp` | Stored-source properties |
| `src/meta/metagroup.h/.cpp` | Group metadata |
| `src/meta/metabase.h` | Revision exclusion marker |
| `src/math/weighting.h/.cpp` | A/B/C/Z weighting names and implementation |
| `src/math/meter.h/.cpp` | Fast/Slow meter and peak/level implementation |

## Generator

| File | Purpose |
|---|---|
| `src/generator/generator.h/.cpp` | Native generator facade, settings, UUID |
| `src/generator/generatorthread.h/.cpp` | Audio worker, source types, gain/frequency/channel controls |
| `src/generator/outputdevice.h/.cpp` | Common generated output device |
| `src/generator/pinknoise.*`, `whitenoise.*`, `sinnoise.*`, `sinsweep.*`, `musicnoise.*`, `burstnoise.*`, `mlsplus.*`, `brownnoise.*`, `sinburst.*` | Generator implementations |

## Main signal flow

```text
UDP hello every 1 s
  -> remote::Server::sendHello()
  -> remote::Network::sendUDP()
  -> remote::Client::processData()
  -> discover source/generator entries

Source property change
  -> remote::Server::sourceNotify()
  -> UDP multicast
  -> remote::Client::processData()
  -> requestChanged/requestData as needed

TCP request
  -> remote::Client::requestSource()
  -> remote::Network::sendTCP()
  -> remote::Server::tcpCallback()
  -> Qt meta-property read/write or source method
  -> qCompress(JSON response)

Source data
  -> Abstract::Source::frequencyDomainSize()/frequency()/module()/magnitudeRaw()/phase()/coherence()
  -> Abstract::Source::timeDomainSize()/impulseTime()/impulseValue()
  -> sourceData JSON
  -> remote::Item::applyData()
```

Supporting evidence: `src/remote/server.cpp:54-142,145-337`; `src/remote/remoteclient.cpp:96-330`; `src/remote/item.cpp:113-150`.
