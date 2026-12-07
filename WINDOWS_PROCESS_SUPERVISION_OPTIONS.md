# Windows Process Supervision Options

## Short assessment

The existing project does not implement OS-enforced process containment. `ProcessSupervisor.run` deliberately fails
closed. A recommended Phase 3A.3+ implementation would use a dedicated native supervisor process that creates a Windows
Job Object and runs exactly one Node child process in it.

No implementation or native dependency was added during this audit.

## Windows Job Objects

Windows Job Objects can assign hard limits and terminate the entire process tree.

Relevant enforceable mechanisms include:

- Job Object active-process limit.
- `JOB_OBJECT_LIMIT_JOB_MEMORY` committed memory limit.
- `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`.
- `JOB_OBJECT_LIMIT_PROCESS_MEMORY` per-process memory limit.
- Job completion ports or wait handles for abnormal exit and timeout.
- Process assignment and child-process containment.

`JOB_OBJECT_LIMIT_JOB_MEMORY` is the closest fit for aggregate job containment. It is not a maximum RSS or heap limit;
it is an enforced committed-memory limit. A per-process limit may protect the main process but might not cover
descendants. Both can be combined only after Windows/Node compatibility is established.

Job limits are OS enforcement only if the implementation correctly assigns the child process and descendants before
any potentially hazardous work begins.

## Dedicated native supervisor

A small native executable (for example C++ using Windows APIs) is preferable to in-process P/Invoke or native Node
addons. It can:

1. Create the Job Object.
2. Configure memory, process count, termination, and child limits.
3. Spawn Node with a validated executable and arguments.
4. Assign the Node process before execution.
5. Start a 30-second supervisor deadline.
6. Wait for process exit or timeout.
7. Terminate the Job Object on timeout, failure, or operator cancellation.
8. Wait for descendants and report cleanup status.
9. Exit and close the Job Object handle.

The native supervisor avoids JavaScript timers as the sole mechanism and keeps native resource control outside the
Node protocol code.

## Process-tree termination

On timeout or abnormal process exit:

- Set `KILL_ON_JOB_CLOSE`.
- Call Job Object termination with the supervisor as the owner.
- Re-wait for process and handle exit.
- Treat any descendant/process-leak result as validation failure.

Taskkill-style process-name termination is weaker and must not be used as the primary mechanism. `taskkill /T /F`
can terminate a process tree, but it is not a substitute for an OS memory cap and cannot reliably prove cleanup.

## Execution deadlines

The native supervisor should enforce an external wall-clock deadline independently of Node. It must use a monotonic
wait or Windows wait API rather than JavaScript timers. Any timeout should terminate the Job and not allow retries.

## Hard memory limits

- Job memory limits are enforceable OS limits.
- Node `--max-old-space-size` is a V8 heap soft/operational limit and does not cap RSS or native/ArrayBuffer memory.
- Windows page/working-set limits are not equivalent to committed memory limits.
- Monitoring `process.memoryUsage()` is not an enforced hard limit.
- External Job Objects or a native supervisor are required for enforceable live validation.

## Recommended architecture

Recommended:

1. No live validation until a native supervisor is separately approved and implemented.
2. Keep protocol code fail-closed and independent of supervisor success.
3. Supervisor starts one Node child.
4. Job is created and its limit set before launch or immediately after launch before protocol work.
5. Exactly one approved TCP endpoint and one read-only request are permitted.
6. The supervisor records exit status, wall time, kill reason, and cleanup completion.
7. Remove temporary output and fixture state after abnormal termination.

Not recommended:

- Adding a Node native addon to the application package without approval.
- Treating `--max-old-space-size=256` or `--heapsnapshot-signal` as a Windows memory limit.
- Child-process monitoring by polling RSS.
- Retrying after timeout or memory exhaustion.
- Live validation launched directly from the main CLI.

## ProcessSupervisor status

`src/validation/process-supervisor.ts` is intentionally fail-closed and should remain unchanged until an approved native
supervisor exists. It does not currently communicate with the OS or create a process.
