# Network Protocol

## Verified repository state

- Repository: <https://github.com/psmokotnin/osm>
- Branch: `master`
- Commit: `1e08de2322f5e8849e1ba39e1d3993187a7cc75c`
- Latest tag: `v1.5.2`
- Tag/branch API diff: none; `v1.5.2` resolves to the inspected `master` commit
- Independently versioned API: none found; API identity is `"Open Sound Meter"` plus application git version

## Transport

| Function | Transport | Bind/port | Address |
|---|---|---|---|
| Discovery and notifications | UDP | 49007 | multicast `239.255.42.42`; hello also sent via UDP broadcast in `sendHello()` |
| Source/generator requests | TCP | 49007 | OSM server listens on `0.0.0.0:49007` |

Evidence: `src/remote/network.h:32-47`; `src/remote/network.cpp:21-77,84-150`; `src/remote/server.cpp:280-325`.

The reported `239.255.42.42:49007` values are now verified by source. UDP multicast TTL is 1. The Companion module's configured UDP TTL 128 is not a match requirement but can affect third-party networking behavior.

## UDP lifecycle

1. The server starts a network thread.
2. TCP listens on IPv4 all interfaces.
3. UDP binds `QHostAddress::AnyIPv4` on 49007 and joins `239.255.42.42`.
4. A `hello` is sent immediately and every 1000 ms.
5. Source property changes and `readyRead`/`levels` events are multicast.
6. Stopping closes the UDP/TCP server.

Evidence: `src/remote/server.cpp:29-51,94-142,280-325`; `src/remote/network.cpp:21-77`.

The UDP client binds the same port and joins the multicast group. It stores server TCP endpoints by server UUID and source address/advertised port.

Evidence: `src/remote/remoteclient.cpp:20-53,183-250,281-330`.

## Discovery example

```json
{"api":"Open Sound Meter","version":"<git version>","host":"lab-pc","message":"hello","uuid":"<server uuid>","time":"22:02:13","port":49007,"multicast":"239.255.42.42","sources":[{"uuid":"<source uuid>","objectName":"Measurement"}],"generator":"disable"}
```

Do not connect from multicast sender source port; use the JSON `port` field and `senderAddress`.

## TCP framing

For both directions:

1. Compact or arbitrary JSON is encoded by `QJsonDocument::toJson(Compact)`.
2. A 4-byte little-endian signed 32-bit payload size is prepended.
3. Payload is `qCompress()` for server responses.
4. Client requests are not `qCompress()` by `sendTCP()`.
5. TCP responses are written in 32767-byte chunks.
6. Server disconnects after one complete response.

Evidence: `src/remote/network.cpp:84-150`; `src/remote/tcpreciever.cpp:29-74`; `src/remote/tcpreciever.h:29-53`.

Verified request header example:

```text
[04 byte little-endian size][request JSON bytes]
```

Verified response header:

```text
[04 byte little-endian size of qCompress(response)][qCompress(response) bytes]
```

The code reads 4 bytes on the first `readyRead`, then waits for the full declared payload. It does not restart cleanly if only 1-3 header bytes arrive; malformed and fragmented header handling should be considered a compatibility risk.

## Message encoding

- JSON object keys and strings use Qt JSON encoding, normally UTF-8.
- Compact JSON has no framing newline.
- UDP datagrams are raw JSON.
- TCP request payload is raw JSON.
- TCP response payload is compressed by Qt `qCompress`, which must then be passed to `qUncompress`.
- The TCP size is little-endian.

## Timeouts and heartbeat

- TCP receiver timeout: 10 seconds.
- UDP hello interval: 1 second.
- No application ACK or keepalive message.
- TCP socket keepalive and low-delay options are enabled.
- UDP hello is the only server presence heartbeat.
- The remote item state timer: 1 second after state changed.
- Client request timer: 250 ms.
- Per-source data freshness is not represented by the protocol.

Evidence: `src/remote/tcpreciever.h:31`; `src/remote/server.h:34`; `src/remote/remoteclient.h:36-64`; `src/remote/item.cpp:127-136`.

## Reconnection and connection lifecycle

- UDP is stateless and discovery refreshes server entries every hello.
- A TCP socket is created per request and then disconnected.
- The official client has no long-lived measurement TCP connection.
- There is no TCP reconnect loop; the next timer/request repeats.
- On no server entry or data error, source state becomes error and may be deactivated.
- Generator state resets to `NOT_AVAILABLE` after 1 second unless renewed.

Evidence: `src/remote/network.cpp:105-150`; `src/remote/remoteclient.cpp:96-122,252-330`; `src/remote/generatorremote.cpp:119-151`.

## Multiple clients

Multiple TCP clients are supported by a `QTcpServer` with a receiver per connection. UDP notifications are multicast to all listeners. Multiple UDP listeners on the same host require multicast socket reuse, configured in the Companion module. Multiple clients can each send `update`, `command`, or generator updates; no ordering, ownership, or conflict arbitration exists.

Evidence: `src/remote/network.cpp:84-107`; `src/remote/server.cpp:145-154`.

## Security

No authentication or encryption. Binding to `AnyIPv4` exposes the API to reachable IPv4 networks. Multicast discovery is unauthenticated. The source UUID is effectively an identifier, not a capability token.
