# Phase 3A.4 Windows Supervisor Report

## Status

The standalone C++ supervisor source exists under `native/windows-supervisor/`, but no executable was verified.

## Architecture

The supervisor:

- Creates a Windows Job Object.
- Sets aggregate job memory and active-process limits.
- Sets `KILL_ON_JOB_CLOSE`.
- Creates the worker suspended.
- Assigns it to the Job Object.
- Verifies `IsProcessInJob`.
- Resumes only after assignment verification.
- Enforces a 30-second external wall-clock deadline.
- Terminates the job on timeout, cancellation, or resume failure.
- Captures stdout/stderr through bounded drain threads.
- Rejects shell execution and invalid contracts.
- Returns a JSON structured execution result.

## Node trust boundary

`ProcessSupervisor` is fail-closed:

- Unsupported platforms are rejected.
- Only `offline-validation` operations are accepted.
- Worker arguments are bounded.
- Native supervisor availability is checked.
- `contained` and `cleanupVerified` must both be true.
- Invalid or incompatible output is rejected.

## Native build requirements

Required:

- Windows.
- Windows 10/11 SDK headers and libraries.
- MSVC `cl.exe` or clang-cl plus MSVC-compatible CRT headers.
- CMake 3.20 or newer.
- A usable CMake generator (`Ninja`, Visual Studio/MSBuild, or equivalent).

Example with a configured Visual Studio/MSVC environment:

```powershell
cmake -S native/windows-supervisor -B native/windows-supervisor/build -G "Ninja" -DCMAKE_CXX_COMPILER=cl
cmake --build native/windows-supervisor/build
```

The source should also work with clang-cl when installed with a complete MSVC/Windows SDK environment.

## Current blocker

Available tools included CMake and LLVM/Clang, plus Windows SDK libraries. No Ninja executable and no complete
MSVC CRT environment were available. Direct clang-cl compilation failed because `excpt.h` was missing. CMake could not
configure because no usable build program/generator was available.

No native binary was fabricated or falsely reported as verified.
