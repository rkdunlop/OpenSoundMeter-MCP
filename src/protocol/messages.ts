import { RESOURCE_POLICY } from "./resource-policy.js";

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

export function serializeReadOnlyRequest(request: RequestEnvelope): Buffer {
  if (!request || typeof request !== "object") throw new ReadOnlyViolationError("invalid request object");
  assertReadOnlyMessage(request.message);
  if (typeof request.name !== "string" || typeof request.version !== "string" ||
      typeof request.uuid !== "string" || typeof request.objectName !== "string") {
    throw new ReadOnlyViolationError("invalid request fields");
  }
  if (request.name !== "Open Sound Meter") throw new ReadOnlyViolationError(request.name);
  if (Buffer.byteLength(request.version, "utf8") > 1024 ||
      Buffer.byteLength(request.uuid, "utf8") > 1024 ||
      Buffer.byteLength(request.objectName, "utf8") > 4096 ||
      Buffer.byteLength(request.name, "utf8") > 128) {
    throw new ReadOnlyViolationError("request field exceeds resource limit");
  }
  if (request.data !== undefined) throw new ReadOnlyViolationError("request data is not permitted");
  let serialized: string;
  try {
    serialized = JSON.stringify(request);
  } catch {
    throw new ReadOnlyViolationError("request serialization failed");
  }
  if (typeof serialized !== "string") throw new ReadOnlyViolationError("request serialization failed");
  if (Buffer.byteLength(serialized, "utf8") > RESOURCE_POLICY.outboundRequestBytes) {
    throw new ReadOnlyViolationError("serialized request exceeds outbound resource limit");
  }
  return Buffer.from(serialized, "utf8");
}

export function serializeOutboundPayload(payload: object): Buffer {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new ReadOnlyViolationError("outbound payload must be an object");
  }
  let serialized: string;
  try {
    serialized = JSON.stringify(payload);
  } catch {
    throw new ReadOnlyViolationError("outbound payload serialization failed");
  }
  if (typeof serialized !== "string") throw new ReadOnlyViolationError("outbound payload serialization failed");
  if (Buffer.byteLength(serialized, "utf8") > RESOURCE_POLICY.outboundRequestBytes) {
    throw new ReadOnlyViolationError("serialized outbound payload exceeds resource limit");
  }
  return Buffer.from(serialized, "utf8");
}
