# Phase 3A.3 Offline Test Results

## Conservative resource budget

Offline benchmark processes used Node `--max-old-space-size=256`. This is an additional containment assumption for
these synthetic tests, not an operating-system memory limit. Test inputs were capped at 10 MiB decompressed payload
and small loopback frames. No live endpoint or UDP discovery was used.

The process-level peak observed in the final benchmark was:

- RSS: 72.691 MiB
- JavaScript heap used: 6.387 MiB
- External memory: 13.195 MiB
- ArrayBuffer: 10.824 MiB

The benchmark start was approximately 33.840 MiB RSS and 5.437 MiB heap used.

## Regression validation

| Check | Result |
|---|---|
| Unit/integration tests | 72 passed, 16 files passed |
| Coverage | 81.16% statements, 83.56% branches, 85.54% functions, 81.16% lines |
| Build | Passed |
| Typecheck | Passed |
| Lint | Passed |
| CLI help | Passed |

## Synthetic results

| Test | Expected | Actual | Time |
|---|---|---|---:|
| Valid payload | Processed | 24 bytes, processed | 0.473 ms |
| 1 MiB minus 1 compressed/decompressed payload | Processed | 1,048,575 bytes | 7.886 ms |
| 1 MiB exact compressed/decompressed declaration | Processed | 1,048,576 bytes | 4.791 ms |
| 1 MiB plus 1 decompressed declaration | Rejected | Qt decompressed size 1048577 exceeds limit | 4.655 ms |
| Highly compressible 10 MiB payload | Processed | 10,485,760 bytes | 12.831 ms |
| 10 MiB plus 1 compressed input | Rejected | Qt compressed size 10485761 exceeds limit | 0.186 ms |
| Malformed zlib stream | Rejected | `incorrect header check` | 1.156 ms |
| Trailing compressed data | Rejected | `Trailing junk found after the end` | 0.519 ms |
| Truncated frame header | Pending, no allocation completion | `[]`, pending | 0.248 ms |
| Excessive declared frame length | Rejected | Payload length 101 exceeds limit 100 | 0.114 ms |
| Negative declared frame length | Rejected | Payload length -1 | 0.130 ms |
| Multiple frames in one chunk | Rejected | Unexpected trailing bytes | 0.130 ms |
| Fragmented frame | Reassembled | 5 bytes returned | 0.111 ms |
| Frequency rows at 32,768 | Processed | 32,768 rows | 24.144 ms |
| Frequency rows at 32,769 | Rejected | Row-count limit | 6.801 ms |
| Impulse rows at 65,536 | Processed | 65,536 rows | 20.299 ms |
| Impulse rows at 65,537 | Rejected | Row-count limit | 6.271 ms |

## Mock TCP server results

| Test | Expected | Actual | Time |
|---|---|---|---:|
| Valid loopback response | Processed | Resolved | 16.699 ms |
| Fragmented loopback response | Reassembled | Resolved | 14.992 ms |
| Trailing loopback data | Rejected | Unexpected trailing bytes | 2.724 ms |
| Excessive declared length | Rejected | TCP ended before response | 3.645 ms |
| Multiple loopback frames | Rejected | Unexpected trailing bytes | 2.451 ms |
| Slow/stalled response | Request timeout | `TCP request timeout` at 29.941 ms | 29.941 ms |
| Ten repeated sequential requests | Ten clean resolutions | Ten requests resolved | 1.522-6.116 ms each |
| Concurrent requests | Second request rejected | Direct synthetic check returned `Concurrent TCP request limit exceeded: 1` | Immediate |

## Snapshot and fixture results

| Test | Expected | Actual |
|---|---|---|
| Snapshot below 16 MiB | Saved | Saved and temp directory cleaned |
| Snapshot above 16 MiB | Rejected | `Serialized snapshot exceeds limit 16777216` |
| Fixture exactly 16 bytes | Accepted | Recorded |
| Fixture 16 + 1 bytes | Rejected | `Fixture storage quota exceeded: 17 > 16` |

## Memory notes

The benchmark distinguished RSS, JS heap, external memory, and ArrayBuffer allocations using
`process.memoryUsage()`. RSS did not track exactly with heap/external allocations and is treated as an observation,
not a hard limit.

The 10 MiB highly compressible case peaked at about 20.789 MiB additional RSS and 20.010 MiB additional external
memory in the per-case delta. The exact process peak was 72.691 MiB RSS and 10.824 MiB ArrayBuffer.

## Reproduction

1. Run `npm test`.
2. Run `npm run build`.
3. Run `npm run typecheck`.
4. Run `npm run lint`.
5. Run `npm run test:coverage`.
6. Run `npm run cli -- --help`.
7. Run the bounded benchmark:
   `node --max-old-space-size=256 C:\Users\kyle\.copilot\session-state\6bf77515-7f98-4544-aeb6-1344dba5d960\files\phase3a3-offline-benchmark.mjs`
8. Run the storage benchmark:
   `node --max-old-space-size=256 C:\Users\kyle\.copilot\session-state\6bf77515-7f98-4544-aeb6-1344dba5d960\files\phase3a3-storage-benchmark.mjs`

The benchmark scripts are outside the repository session artifacts and are not production changes.
