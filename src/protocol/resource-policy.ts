export const RESOURCE_POLICY = {
  outboundRequestBytes: 64 * 1024,
  requestChanged: {
    compressedPayloadBytes: 1024 * 1024,
    decompressedPayloadBytes: 1024 * 1024
  },
  requestData: {
    compressedPayloadBytes: 10 * 1024 * 1024,
    decompressedPayloadBytes: 10 * 1024 * 1024
  },
  measurement: {
    frequencyRows: 32_768,
    impulseRows: 65_536
  },
  fixtureStorageBytes: 16 * 1024 * 1024,
  snapshotBytes: 16 * 1024 * 1024,
  concurrentRequests: 1,
  automaticRetries: 0
} as const;
