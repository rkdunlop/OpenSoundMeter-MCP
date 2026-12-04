import { MockOsmServer } from "../tests/mock/mock-osm-server.js";
import { OsmClient } from "../client/osm-client.js";

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function print(value: unknown): void {
  console.log(JSON.stringify(value, null, 2));
}

async function main(): Promise<void> {
  const command = process.argv[2] ?? "help";
  if (["help", "--help", "-h"].includes(command)) {
    print({
      usage: "npm run cli -- <mock|discover|sources|settings|measurement|levels|snapshot|health>",
      note: "Commands default to loopback mock mode. Live mode requires --live and explicit --ip/--tcp-port."
    });
    return;
  }

  if (command === "mock") {
    const tcpPort = Number(arg("--tcp-port") ?? 49007);
    const udpPort = Number(arg("--udp-port") ?? tcpPort);
    const server = new MockOsmServer({ tcpPort, udpPort, host: "127.0.0.1" });
    await server.start();
    print({ status: "mock server running", tcpPort, udpPort });
    return;
  }

  if (process.argv.includes("--live")) {
    const ip = arg("--ip");
    const port = Number(arg("--tcp-port") ?? 49007);
    if (!ip) throw new Error("Live mode requires --ip");
    const client = new OsmClient({
      liveMode: true,
      approvedEndpoints: [{ ip, tcpPort: port }],
      udpInterfaceAddress: arg("--interface")
    });
    await runClientCommand(client, command);
  } else {
    const tcpPort = Number(arg("--tcp-port") ?? 49107);
    const udpPort = Number(arg("--udp-port") ?? tcpPort);
    const server = new MockOsmServer({ tcpPort, udpPort, host: "127.0.0.1" });
    await server.start();
    try {
      const client = new OsmClient({
        approvedEndpoints: [{ ip: "127.0.0.1", tcpPort }],
        liveMode: true,
        udpInterfaceAddress: "127.0.0.1",
        udpPort
      });
      await runClientCommand(client, command);
    } finally {
      await server.stop();
    }
  }
}

async function runClientCommand(client: OsmClient, command: string): Promise<void> {
  if (command === "discover" || command === "sources" || command === "health") {
    await client.discover();
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  const servers = client.servers.list();
  const server = arg("--server-uuid")
    ? client.servers.get(arg("--server-uuid")!)
    : servers[0];
  if (!server) throw new Error("No approved OSM server discovered");
  const source = arg("--source-uuid")
    ? client.sources.get(arg("--source-uuid")!)
    : client.sources.list(server.serverUuid)[0];
  if (!source) throw new Error("No source available");

  if (command === "discover") print(servers);
  else if (command === "sources") print(client.sources.list(server.serverUuid));
  else if (command === "settings") print(await client.getSourceSettings(server.serverUuid, source.sourceUuid));
  else if (command === "measurement") print(await client.getMeasurement(server.serverUuid, source.sourceUuid));
  else if (command === "levels") {
    client.onLevels(print);
    await new Promise((resolve) => setTimeout(resolve, 150));
  } else if (command === "snapshot") {
    print(await client.createSnapshot(server.serverUuid, source.sourceUuid, {
      label: arg("--label"),
      microphonePositionLabel: arg("--position"),
      operatorNotes: arg("--notes"),
      outputDirectory: arg("--output")
    }));
  } else if (command === "health") {
    print({ servers, sources: client.sources.list(), staleThresholdMs: 5000 });
  } else throw new Error(`Unknown command: ${command}`);
  await client.stopDiscovery();
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
