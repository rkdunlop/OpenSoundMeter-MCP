export const OUTER_HEADER_SIZE = 4;

export class PayloadLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PayloadLimitError";
  }
}

export function encodeFrame(payload: Buffer | Uint8Array): Buffer {
  const bytes = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
  const header = Buffer.alloc(4);
  header.writeInt32LE(bytes.length, 0);
  return Buffer.concat([header, bytes]);
}

export class FrameAccumulator {
  private buffer = Buffer.alloc(0);
  private readonly maxPayloadBytes: number;

  constructor(maxPayloadBytes = 16 * 1024 * 1024) {
    if (!Number.isSafeInteger(maxPayloadBytes) || maxPayloadBytes < 0) {
      throw new RangeError("Maximum payload size must be a non-negative safe integer");
    }
    this.maxPayloadBytes = maxPayloadBytes;
  }

  push(chunk: Buffer): Buffer[] {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    const frames: Buffer[] = [];

    while (this.buffer.length >= OUTER_HEADER_SIZE) {
      const declared = this.buffer.readInt32LE(0);
      if (declared < 0) {
        throw new PayloadLimitError(`Negative payload length: ${declared}`);
      }
      if (declared > this.maxPayloadBytes) {
        throw new PayloadLimitError(`Payload length ${declared} exceeds limit ${this.maxPayloadBytes}`);
      }
      const frameLength = OUTER_HEADER_SIZE + declared;
      if (this.buffer.length < frameLength) break;
      frames.push(this.buffer.subarray(OUTER_HEADER_SIZE, frameLength));
      this.buffer = this.buffer.subarray(frameLength);
    }
    return frames;
  }

  reset(): void {
    this.buffer = Buffer.alloc(0);
  }

  pendingLength(): number {
    return this.buffer.length;
  }
}
