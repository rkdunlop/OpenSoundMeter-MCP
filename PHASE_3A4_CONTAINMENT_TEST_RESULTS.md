# Phase 3A.4 Containment Test Results

## Native containment status

Not verified. The native executable was not built due to the toolchain blocker described in
`PHASE_3A4_WINDOWS_SUPERVISOR_REPORT.md`.

## Containment cases

| Case | Status |
|---|---|
| Normal worker completion | Not executed; native executable unavailable |
| Assignment before execution | Source implemented; not executable-verified |
| Invalid supervisor arguments | Node contract tests pass; native binary not built |
| Worker timeout | Not executed |
| Worker crash | Not executed |
| Operator cancellation | Not executed |
| Memory-limit enforcement | Not executed |
| Native/external memory limits | Not executed |
| Unauthorized child creation | Not executed |
| Supervisor abnormal termination | Not executed |
| Bounded stdout/stderr | Source implemented; not executable-verified |
| Process-tree cleanup | Not executed |
| Missing/incompatible supervisor | Verified fail-closed by unit tests |
| Repeated supervised executions | Not executed |
| No unsupervised fallback | Verified at integration boundary: native unavailable is rejected |

## Synthetic benchmark

Repository-owned benchmark: `tools/phase3a4-offline-resource-check.mjs`

Measured process memory at completion:

- RSS: 63.885 MiB
- JS heap used: 16.775 MiB
- External: 2.439 MiB
- ArrayBuffer: 0.133 MiB

Included boundaries passed or rejected as documented. The exact 10 MiB decompressed payload produced 10,485,760 bytes;
the declaration above 10 MiB was rejected. The malformed stream, multiple-frame, excessive-frame, and row-limit cases
were rejected.
