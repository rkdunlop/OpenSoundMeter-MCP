import { describe, expect, it } from "vitest";
import { assertReadOnlyMessage, createReadOnlyRequest, serializeReadOnlyRequest, ReadOnlyViolationError } from "../../src/protocol/messages.js";

describe("read-only enforcement", () => {
  it("allows only requestChanged and requestData", () => {
    expect(() => assertReadOnlyMessage("requestChanged")).not.toThrow();
    expect(() => assertReadOnlyMessage("requestData")).not.toThrow();
  });

  it("rejects writes, commands, and unknown messages", () => {
    for (const message of ["update", "command", "store", "resetAverage", "applyAutoGain", "anything"]) {
      expect(() => assertReadOnlyMessage(message)).toThrow(ReadOnlyViolationError);
    }
  });

  it("creates a stable read-only request envelope", () => {
    expect(createReadOnlyRequest("1.5.2", "requestData", "source", "Measurement")).toEqual({
      name: "Open Sound Meter",
      version: "1.5.2",
      message: "requestData",
      uuid: "source",
      objectName: "Measurement"
    });
  });

  it("bounds serialized outbound request fields", () => {
    const request = createReadOnlyRequest("1.5.2", "requestData", "source", "Measurement");
    expect(serializeReadOnlyRequest(request).length).toBeLessThan(1024);
    expect(() => serializeReadOnlyRequest({
      ...request,
      uuid: "x".repeat(4096)
    })).toThrow(ReadOnlyViolationError);
  });
});
