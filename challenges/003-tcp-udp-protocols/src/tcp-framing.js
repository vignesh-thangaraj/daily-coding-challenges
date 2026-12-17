const DEFAULT_MAX_PAYLOAD = 1024 * 1024;

/** Add an explicit message boundary to TCP's unbounded byte stream. */
export function encodeTcpMessage(payload) {
  if (!Buffer.isBuffer(payload)) payload = Buffer.from(payload);
  if (payload.length > 0xffffffff) throw new RangeError("TCP message exceeds the 32-bit length field");
  const frame = Buffer.allocUnsafe(4 + payload.length);
  frame.writeUInt32BE(payload.length, 0);
  payload.copy(frame, 4);
  return frame;
}

export class TcpMessageDecoder {
  #buffer = Buffer.alloc(0);
  #maxPayload;

  constructor({ maxPayload = DEFAULT_MAX_PAYLOAD } = {}) {
    if (!Number.isInteger(maxPayload) || maxPayload < 0 || maxPayload > 0xffffffff) {
      throw new RangeError("maxPayload must be an unsigned 32-bit integer");
    }
    this.#maxPayload = maxPayload;
  }

  push(chunk) {
    if (!Buffer.isBuffer(chunk)) throw new TypeError("TCP chunks must be Buffers");
    this.#buffer = this.#buffer.length ? Buffer.concat([this.#buffer, chunk]) : chunk;
    const messages = [];
    let offset = 0;

    while (this.#buffer.length - offset >= 4) {
      const length = this.#buffer.readUInt32BE(offset);
      if (length > this.#maxPayload) throw new RangeError(`TCP message length ${length} exceeds limit ${this.#maxPayload}`);
      if (this.#buffer.length - offset - 4 < length) break;
      messages.push(Buffer.from(this.#buffer.subarray(offset + 4, offset + 4 + length)));
      offset += 4 + length;
    }

    this.#buffer = this.#buffer.subarray(offset);
    return messages;
  }

  get bufferedBytes() {
    return this.#buffer.length;
  }
}
