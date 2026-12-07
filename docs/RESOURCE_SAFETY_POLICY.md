# Resource Safety Policy

| Resource | Policy |
|---|---:|
| `requestChanged` compressed payload | 1 MiB |
| `requestChanged` decompressed payload | 1 MiB |
| `requestData` compressed payload | 10 MiB |
| `requestData` decompressed payload | 10 MiB |
| Serialized outbound request | 64 KiB |
| Native Measurement frequency rows | 32,768 |
| Native Measurement impulse rows | 65,536 |
| Aggregate fixture storage | 16 MiB |
| Serialized snapshot | 16 MiB |
| Concurrent requests | 1 |
| Automatic retries | 0 |

Outer TCP framing headers are counted separately from payload limits. Limits are applied before parsing,
normalization, persistence, or snapshot serialization. Valid data is rejected rather than truncated when a
bound is exceeded.
