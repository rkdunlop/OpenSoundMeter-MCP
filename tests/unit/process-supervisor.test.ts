import { describe, expect, it } from "vitest";
import { ProcessSupervisor } from "../../src/validation/process-supervisor.js";

describe("process supervisor fail-closed integration", () => {
  it("rejects operations outside the approved offline contract", async () => {
    const supervisor = new ProcessSupervisor("missing-supervisor.exe");
    await expect(supervisor.run({
      executable: "node.exe",
      args: ["-e", "0"]
    })).rejects.toThrow("approved offline validation contract");
  });

  it("rejects shell extensions and invalid memory limits", async () => {
    const supervisor = new ProcessSupervisor("missing-supervisor.exe");
    await expect(supervisor.run({
      approvedOperation: "offline-validation",
      executable: "worker.cmd",
      args: []
    })).rejects.toThrow("Shell");
    await expect(supervisor.run({
      approvedOperation: "offline-validation",
      executable: "node.exe",
      args: [],
      hardCommittedMemoryBytes: 1
    })).rejects.toThrow("Invalid supervisor memory limit");
  });

  it("rejects unavailable native supervisor after validating the contract", async () => {
    const supervisor = new ProcessSupervisor("missing-supervisor.exe");
    await expect(supervisor.run({
      approvedOperation: "offline-validation",
      executable: "node.exe",
      args: ["-e", "0"]
    })).rejects.toThrow("Native Windows supervisor");
  });
});
