# Phase 3A.4 Remediation Report

## Decision

**NO-GO** for proposing live validation.

TypeScript resource remediation is implemented and its offline regression suite passes. Native Windows process containment
source is implemented, but this machine cannot produce a verified executable because no complete Windows C++ build
toolchain was found. In particular, no MSVC headers were available for clang-cl; CMake was available but Ninja and the
installed generator environment were not usable. Native containment therefore remains unverified.

## Phase 3A.3 resolution status

| Finding | Severity | Resolution |
|---|---|---|
| P3A3-C1 process containment | Critical | Source scaffold added; blocked from verification by missing complete native toolchain |
| P3A3-H1 outbound payload limits | High | Resolved: 64 KiB outbound JSON limit, field validation, explicit frame limits |
| P3A3-H2 snapshot serialization | High | Resolved: bounded recursive structure/size validation before JSON stringify |
| P3A3-M1 decompression policy consistency | Medium | Resolved: explicit `qtDecompress` limits; no implicit default |
| P3A3-M2 snapshot load race | Medium | Resolved: open handle plus bounded reads up to limit + 1 |
| P3A3-M3 fixture quota | Medium | Resolved: serialized per-directory reservations and existing-storage scan |
| P3A3-L1 coverage gaps | Low | Improved direct fixture, snapshot, concurrency, and supervisor fail-closed tests |

## Implemented TypeScript hardening

- Central `outboundRequestBytes` policy is 64 KiB.
- Outbound JSON serialization is performed only after payload type validation and is size checked.
- `qtCompress` validates decompressed input and compressed output limits.
- `qtDecompress` requires explicit decompressed and compressed limits.
- Frame encoding rejects invalid payload lengths and signed 32-bit overflow.
- Snapshot save validates schema, nesting, array/field counts, string bytes, and circular references before stringify.
- Snapshot load uses an opened handle and bounded reads.
- Fixture writes are mutex-serialized by absolute directory, existing fixture storage is scanned, reservations are
  released on failure, and `.tmp` files are cleaned up.
- Native supervisor integration remains fail-closed and supports only `approvedOperation: "offline-validation"`.

## Remaining risks

- Native executable is not built or tested.
- Memory-limit event attribution is not independently verified.
- Unauthorized descendant, crash, cancellation, and process-tree cleanup require native testing.
- Overall coverage is improved but ProcessSupervisor native integration remains 0% for unavailable native execution.

## Validation

- 82 tests passed across 18 test files.
- Build, typecheck, lint, and CLI help passed.
- Coverage run passed with 79 tests before the final process-supervisor test addition; final unit suite is 82 tests.
- Repository-owned bounded benchmark passed all included synthetic boundary cases.
