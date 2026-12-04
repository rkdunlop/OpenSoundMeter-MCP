# Network Configuration

## Discovery

Open Sound Meter discovery uses UDP multicast `239.255.42.42:49007`. Hello messages also use a broadcast path in the native implementation. The client listens on a configurable interface and does not send discovery packets.

## TCP

TCP uses JSON envelopes on port `49007`, with a four-byte little-endian outer payload size. Native server responses use qCompress: four bytes of big-endian uncompressed size followed by zlib data.

## Windows

- Allow UDP 49007 and TCP 49007 only on the trusted AV interface.
- Select the interface explicitly with `--interface` or `udpInterfaceAddress`.
- Do not expose the native server to public networks or VPN routes.
- Do not rely only on advertised server UUID or multicast sender identity.
- Configure an explicit IP and TCP port allowlist in client options.
- Do not add firewall rules or port forwarding automatically.

## Network separation

Use the trusted church AV/VLAN segment. VPN and unrelated adapters can alter route/interface behavior; configure the interface explicitly and verify peer IPs before live use.
