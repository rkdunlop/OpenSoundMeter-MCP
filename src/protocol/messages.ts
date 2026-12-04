export type ReadOnlyMessage = "requestChanged" | "requestData";
export type ForbiddenMessage =
  | "update" | "command" | "store" | "resetAverage"
  | "applyAutoGain" | "generator" | (string & {});

export interface RequestEnvelope {
  name: "Open Sound Meter";
  version: string;
  message: ReadOnlyMessage;
  uuid: string;
  objectName: string;
  data?: unknown;
}

export class ReadOnlyViolationError extends Error {
  constructor(message: string) {
    super(`Read-only transport rejected native message: ${message}`);
    this.name = "ReadOnlyViolationError";
  }
}

export function assertReadOnlyMessage(message: string): asserts message is ReadOnlyMessage {
  if (message !== "requestChanged" && message !== "requestData") {
    throw new ReadOnlyViolationError(message);
  }
}

export function createReadOnlyRequest(
  version: string,
  message: ReadOnlyMessage,
  uuid: string,
  objectName: string
): RequestEnvelope {
  assertReadOnlyMessage(message);
  return { name: "Open Sound Meter", version, message, uuid, objectName };
}
