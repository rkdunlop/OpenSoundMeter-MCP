# Phase 3A.4 Offline Regression Results

## Regression suite

| Check | Result |
|---|---|
| Unit/integration tests | 82 passed across 18 files |
| Build | Passed |
| Typecheck | Passed |
| Lint | Passed |
| Coverage run | 79 tests passed; direct new coverage added |
| CLI help | Passed |
| Native build | Blocked by missing complete MSVC/Windows SDK build environment |
| Native tests | Blocked, native executable unavailable |

## Direct safety coverage

Added tests for:

- Outbound field and serialized-size limits.
- Invalid signed frame lengths.
- Snapshot oversize serialization.
- Circular snapshot structures.
- Snapshot load oversize.
- Fixture exact/quota and restart/concurrency behavior.
- Concurrent in-flight TCP requests.
- ProcessSupervisor fail-closed contract and unavailable native supervisor.
- Existing TCP cancellation and timeout cleanup tests.

## Bounded benchmark

Run:

```powershell
npm run build
node --max-old-space-size=256 tools/phase3a4-offline-resource-check.mjs
```

The benchmark is repository-owned and uses synthetic inputs only. It does not open UDP or live TCP endpoints.
