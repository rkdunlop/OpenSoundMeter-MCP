# Bounded Native Validation Procedure

Live native validation remains prohibited during recovery. A future live run requires fresh operator approval and
a verified external Windows Job Object or equivalent OS-enforced committed-memory limit.

The standalone supervisor source is under `native/windows-supervisor/`. It must be built and executed before any
native validation path. Supported builds require Windows SDK headers/libraries and an MSVC or clang-cl toolchain.

1. Start exactly one supervised child process.
2. Apply the 512 MiB committed-memory limit and 30-second external deadline before response processing.
3. Permit exactly one approved endpoint and exactly one read-only request.
4. For settings-only retrieval, issue only `requestChanged`.
5. For measurement retrieval, issue only `requestData` after separate approval.
6. Record stage diagnostics, byte counts, hashes, exit status, and memory observations.
7. Stop on any resource, protocol, timeout, identity, or cleanup failure. Do not retry.

No live run is ready until Job Object support is established and verified. Node heap settings alone are not sufficient.
