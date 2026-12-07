import { performance } from "node:perf_hooks";
import { qtCompress, qtDecompress } from "../dist/protocol/compression.js";
import { encodeFrame, FrameAccumulator } from "../dist/protocol/framing.js";
import { normalizeFrequencyData, normalizeImpulseData } from "../dist/measurement/normalization.js";
import { RESOURCE_POLICY } from "../dist/protocol/resource-policy.js";

const results = [];
function check(name, operation) {
  const startMemory = process.memoryUsage();
  const start = performance.now();
  let outcome = "ok";
  let detail = "";
  try {
    detail = operation();
  } catch (error) {
    outcome = "rejected";
    detail = error instanceof Error ? error.message : String(error);
  }
  const endMemory = process.memoryUsage();
  results.push({
    name,
    outcome,
    detail: typeof detail === "number" ? String(detail) : detail,
    elapsedMs: Number((performance.now() - start).toFixed(3)),
    rssDeltaMiB: Number(((endMemory.rss - startMemory.rss) / 1048576).toFixed(3)),
    heapUsedDeltaMiB: Number(((endMemory.heapUsed - startMemory.heapUsed) / 1048576).toFixed(3)),
    externalDeltaMiB: Number(((endMemory.external - startMemory.external) / 1048576).toFixed(3)),
    arrayBufferMiB: Number((endMemory.arrayBuffers / 1048576).toFixed(3))
  });
}

check("valid decompression", () => qtDecompress(
  qtCompress(Buffer.from('{"message":"sourceData"}')),
  RESOURCE_POLICY.requestData.decompressedPayloadBytes,
  RESOURCE_POLICY.requestData.compressedPayloadBytes
).length);

check("exact requestData decompressed limit", () => qtDecompress(
  qtCompress(Buffer.alloc(RESOURCE_POLICY.requestData.decompressedPayloadBytes, 65)),
  RESOURCE_POLICY.requestData.decompressedPayloadBytes,
  RESOURCE_POLICY.requestData.compressedPayloadBytes
).length);

check("declaration above limit", () => {
  const payload = qtCompress(Buffer.alloc(1024, 65));
  payload.writeUInt32BE(RESOURCE_POLICY.requestData.decompressedPayloadBytes + 1, 0);
  return qtDecompress(payload,
    RESOURCE_POLICY.requestData.decompressedPayloadBytes,
    RESOURCE_POLICY.requestData.compressedPayloadBytes).length;
});

check("malformed compressed stream", () => qtDecompress(
  Buffer.concat([Buffer.from([0, 0, 0, 8]), Buffer.from([1, 2, 3, 4])]),
  RESOURCE_POLICY.requestData.decompressedPayloadBytes,
  RESOURCE_POLICY.requestData.compressedPayloadBytes
).length);

check("multiple frames", () => new FrameAccumulator(RESOURCE_POLICY.requestData.compressedPayloadBytes).push(
  Buffer.concat([
    encodeFrame(Buffer.from("a")),
    encodeFrame(Buffer.from("b"))
  ])
).length);

check("excessive frame declaration", () => new FrameAccumulator(100).push(
  Buffer.from([101, 0, 0, 0])
).length);

check("frequency exact limit", () => normalizeFrequencyData(
  Array.from({ length: RESOURCE_POLICY.measurement.frequencyRows }, () => [1, 1, 1, 0, 1])
).length);

check("frequency above limit", () => normalizeFrequencyData(
  Array.from({ length: RESOURCE_POLICY.measurement.frequencyRows + 1 }, () => [1, 1, 1, 0, 1])
).length);

check("impulse exact limit", () => normalizeImpulseData(
  Array.from({ length: RESOURCE_POLICY.measurement.impulseRows }, () => [1, 1])
).length);

check("impulse above limit", () => normalizeImpulseData(
  Array.from({ length: RESOURCE_POLICY.measurement.impulseRows + 1 }, () => [1, 1])
).length);

console.log(JSON.stringify({
  platform: process.platform,
  node: process.version,
  heapLimitMiB: 256,
  processMemory: process.memoryUsage(),
  results
}, null, 2));
