import { spawn } from "node:child_process";
import path from "node:path";
import { stat } from "node:fs/promises";

export interface SupervisorOptions {
  executable: string;
  args: string[];
  timeoutMs?: number;
  hardCommittedMemoryBytes?: number;
  cwd?: string;
  approvedOperation?: "offline-validation";
}

export interface SupervisorResult {
  success: boolean;
  exitStatus: number | null;
  elapsedMs: number;
  terminationReason: string;
  contained: boolean;
  cleanupVerified: boolean;
  stdout: string;
  stderr: string;
  stdoutTruncated: boolean;
  stderrTruncated: boolean;
}

export class ProcessSupervisor {
  constructor(private readonly nativeSupervisorExecutable?: string) {}

  async run(options: SupervisorOptions): Promise<SupervisorResult> {
    if (process.platform !== "win32") throw new Error("Windows Job Object supervision is unavailable on this platform");
    if (options.approvedOperation !== "offline-validation") {
      throw new Error("Requested operation is outside the approved offline validation contract");
    }
    if (!options.executable || !Array.isArray(options.args) || options.args.length > 64) {
      throw new Error("Invalid native supervisor worker contract");
    }
    if (options.executable.toLowerCase().endsWith(".cmd") ||
        options.executable.toLowerCase().endsWith(".bat")) {
      throw new Error("Shell commands are not permitted");
    }
    const timeoutMs = options.timeoutMs ?? 30_000;
    const hardMemory = options.hardCommittedMemoryBytes ?? 512 * 1024 * 1024;
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > 300_000) {
      throw new Error("Invalid supervisor timeout");
    }
    if (!Number.isSafeInteger(hardMemory) || hardMemory < 16 * 1024 * 1024 || hardMemory > 512 * 1024 * 1024) {
      throw new Error("Invalid supervisor memory limit");
    }
    if (options.args.some((arg) => typeof arg !== "string" || arg.includes("\0") || arg.includes("\n") || arg.includes("\r"))) {
      throw new Error("Invalid worker argument");
    }
    const native = this.nativeSupervisorExecutable ??
      process.env.OSM_WINDOWS_SUPERVISOR ??
      path.resolve(process.cwd(), "native", "windows-supervisor", "build", "osm-windows-supervisor.exe");
    let nativeInfo;
    try {
      nativeInfo = await stat(native);
    } catch {
      throw new Error("Native Windows supervisor is unavailable");
    }
    if (!nativeInfo.isFile()) throw new Error("Native Windows supervisor path is not a file");

    const supervisorArgs = [
      "--executable", options.executable,
      "--timeout-ms", String(timeoutMs),
      "--memory-bytes", String(hardMemory),
      "--capture-limit", String(1024 * 1024),
      ...options.args.flatMap((arg) => ["--arg", arg]),
      ...(options.cwd ? ["--cwd", options.cwd] : [])
    ];
    return await new Promise<SupervisorResult>((resolve, reject) => {
      const child = spawn(native, supervisorArgs, { shell: false, windowsHide: true });
      let stdout = "";
      let stderr = "";
      let settled = false;
      const timeout = setTimeout(() => {
        if (settled) return;
        child.kill();
        settled = true;
        reject(new Error("Native supervisor protocol timeout"));
      }, timeoutMs + 5000);
      child.stdout?.on("data", (chunk: Buffer) => {
        if (stdout.length + chunk.length <= 1024 * 1024) stdout += chunk.toString("utf8");
      });
      child.stderr?.on("data", (chunk: Buffer) => {
        if (stderr.length + chunk.length <= 1024 * 1024) stderr += chunk.toString("utf8");
      });
      child.once("error", (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        reject(error);
      });
      child.once("close", (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        if (code !== 0 && stdout.trim().length === 0) {
          reject(new Error(`Native supervisor exited unsuccessfully: ${code}; ${stderr.trim()}`));
          return;
        }
        try {
          const result = JSON.parse(stdout) as SupervisorResult;
          if (!result.contained || !result.cleanupVerified) {
            reject(new Error("Native supervisor containment or cleanup verification failed"));
            return;
          }
          resolve(result);
        } catch (error) {
          reject(new Error(`Invalid native supervisor result: ${error instanceof Error ? error.message : "unknown"}`));
        }
      });
    });
  }
}
