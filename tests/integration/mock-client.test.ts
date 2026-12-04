import { describe, expect, it } from "vitest";
import { MockOsmServer } from "../../src/tests/mock/mock-osm-server.js";
import { TcpClient } from "../../src/transport/tcp-client.js";

describe("mock server transport", () => {
  it("returns Qt-compressed source data through the approved TCP client", async () => {
    const tcpPort = 49237;
    const server = new MockOsmServer({ tcpPort, udpPort: tcpPort, host: "127.0.0.1" });
    await server.start();
    try {
      const client = new TcpClient({
        approvedEndpoints: [{ ip: "127.0.0.1", tcpPort }],
        requestTimeoutMs: 2000
      });
      const response = await client.request(
        "127.0.0.1",
        tcpPort,
        "requestData",
        {
          name: "Open Sound Meter",
          version: "1.5.2",
          message: "requestData",
          uuid: "00000000-0000-0000-0000-000000000002",
          objectName: "Measurement"
        }
      );
      expect(response).toMatchObject({ message: "sourceData" });
    } finally {
      await server.stop();
    }
  });
});
