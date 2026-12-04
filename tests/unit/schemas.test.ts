import { describe, expect, it } from "vitest";
import { helloSchema, notificationSchema, sourceSettingsSchema, sourceDataSchema } from "../../src/protocol/schemas.js";

describe("Zod protocol schemas", () => {
  it("validates hello, notification, settings, and data envelopes", () => {
    expect(helloSchema.parse({
      api: "Open Sound Meter", version: "1.5.2", host: "mock", message: "hello",
      uuid: "server", port: 49007, sources: []
    }).uuid).toBe("server");
    expect(notificationSchema.parse({
      api: "Open Sound Meter", version: "1.5.2", message: "readyRead", source: "source"
    }).message).toBe("readyRead");
    expect(sourceSettingsSchema.parse({
      api: "Open Sound Meter", version: "1.5.2", message: "sourceSettings", uuid: "source"
    }).uuid).toBe("source");
    expect(sourceDataSchema.parse({
      api: "Open Sound Meter", version: "1.5.2", message: "sourceData", uuid: "source",
      ftdata: [], timeData: []
    }).uuid).toBe("source");
  });
});
