export interface SupervisorOptions {
  executable: string;
  args: string[];
  timeoutMs?: number;
  hardCommittedMemoryBytes?: number;
  cwd?: string;
}

export class ProcessSupervisor {
  async run(options: SupervisorOptions): Promise<never> {
    void options;
    throw new Error(
      "Windows Job Object supervision is not established in this runtime; live validation is blocked"
    );
  }
}
