export const OUTER_HEADER_SIZE = 4;

export class PayloadLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PayloadLimitError";
  }
}

export function encodeFrame(payload: Buffer | Uint8Array, maxPayloadBytes = 10 * 1024 * 1024): Buffer {
  if (!Number.isSafeInteger(maxPayloadBytes) || maxPayloadBytes < 0 || maxPayloadBytes > 0x7ffffffF) {
    throw new PayloadLimitError("Maximum frame payload size must be a non-negative signed 32-bit integer");
  }
  const bytes = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
  if (!Number.isSafeInteger(bytes.length) || bytes.length > maxPayloadBytes) {
    throw new PayloadLimitError(`Frame payload length ${bytes.length} exceeds limit ${maxPayloadBytes}`);
  }
  const header = Buffer.alloc(4);
  header.writeInt32LE(bytes.length, 0);
  return Buffer.concat([header, bytes]);
}

export class FrameAccumulator {
  private header = Buffer.alloc(OUTER_HEADER_SIZE);
  private headerLength = 0;
  private payload: Buffer | null = null;
  private payloadLength = 0;
  private declaredPayloadLength: number | null = null;
  private complete = false;
  private readonly maxPayloadBytes: number;
  private receivedBytes = 0;

  constructor(maxPayloadBytes = 16 * 1024 * 1024) {
    if (!Number.isSafeInteger(maxPayloadBytes) || maxPayloadBytes < 0) {
      throw new RangeError("Maximum payload size must be a non-negative safe integer");
    }
    this.maxPayloadBytes = maxPayloadBytes;
  }

  push(chunk: Buffer): Buffer[] {
    if (chunk.length === 0) return [];
    if (this.complete) {
      throw new PayloadLimitError("Unexpected trailing bytes after TCP response");
    }
    let offset = 0;

    while (offset < chunk.length) {
      if (this.receivedBytes + (chunk.length - offset) > OUTER_HEADER_SIZE + this.maxPayloadBytes) {
        throw new PayloadLimitError(
          `Cumulative received bytes exceed limit ${OUTER_HEADER_SIZE + this.maxPayloadBytes}`
        );
      }

      if (this.headerLength < OUTER_HEADER_SIZE) {
        const needed = OUTER_HEADER_SIZE - this.headerLength;
        const copied = Math.min(needed, chunk.length - offset);
        chunk.copy(this.header, this.headerLength, offset, offset + copied);
        this.headerLength += copied;
        this.receivedBytes += copied;
        offset += copied;
        if (this.headerLength < OUTER_HEADER_SIZE) break;

        const declared = this.header.readInt32LE(0);
        if (declared < 0) {
          throw new PayloadLimitError(`Negative payload length: ${declared}`);
        }
        if (declared > this.maxPayloadBytes) {
          throw new PayloadLimitError(`Payload length ${declared} exceeds limit ${this.maxPayloadBytes}`);
        }
        this.declaredPayloadLength = declared;
        this.payload = Buffer.allocUnsafe(declared);
        if (declared === 0) {
          this.complete = true;
          if (offset !== chunk.length) {
            throw new PayloadLimitError("Unexpected trailing bytes after TCP response");
          }
          return [Buffer.alloc(0)];
        }
      }

      if (this.payload !== null && this.declaredPayloadLength !== null) {
        const needed = this.declaredPayloadLength - this.payloadLength;
        const copied = Math.min(needed, chunk.length - offset);
        if (copied > 0) {
          chunk.copy(this.payload, this.payloadLength, offset, offset + copied);
          this.payloadLength += copied;
          this.receivedBytes += copied;
          offset += copied;
        }
        if (this.payloadLength === this.declaredPayloadLength) {
          this.complete = true;
          if (offset !== chunk.length) {
            throw new PayloadLimitError("Unexpected trailing bytes after TCP response");
          }
          return [this.payload];
        }
      }
      break;
    }
    return [];
  }

  reset(): void {
    this.header.fill(0);
    this.headerLength = 0;
    this.payload = null;
    this.payloadLength = 0;
    this.declaredPayloadLength = null;
    this.complete = false;
    this.receivedBytes = 0;
  }

  pendingLength(): number {
    return this.complete
      ? 0
      : this.headerLength > 0
        ? OUTER_HEADER_SIZE - this.headerLength + this.payloadLength
        : 0;
  }
}
