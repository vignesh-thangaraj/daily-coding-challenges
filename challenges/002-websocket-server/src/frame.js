export class ProtocolError extends Error {
  constructor(closeCode, message) {
    super(message);
    this.name = "ProtocolError";
    this.closeCode = closeCode;
  }
}

const VALID_OPCODES = new Set([0, 1, 2, 8, 9, 10]);

/** Parse one complete frame from a TCP byte buffer; null means more bytes are needed. */
export function parseFrame(buffer, { maxPayload = 1024 * 1024, maskPolicy = "required" } = {}) {
  if (!Buffer.isBuffer(buffer)) throw new TypeError("buffer must be a Buffer");
  if (!["required", "forbidden", "optional"].includes(maskPolicy)) {
    throw new TypeError('maskPolicy must be "required", "forbidden", or "optional"');
  }
  if (buffer.length < 2) return null;

  const first = buffer[0];
  const second = buffer[1];
  const fin = (first & 0x80) !== 0;
  const rsv = (first >> 4) & 0x07;
  const opcode = first & 0x0f;
  const masked = (second & 0x80) !== 0;
  const marker = second & 0x7f;

  if (rsv !== 0) throw new ProtocolError(1002, "Reserved bits must be zero");
  if (!VALID_OPCODES.has(opcode)) throw new ProtocolError(1002, "Unknown opcode");
  if (maskPolicy === "required" && !masked) throw new ProtocolError(1002, "Client frames must be masked");
  if (maskPolicy === "forbidden" && masked) throw new ProtocolError(1002, "Server frames must not be masked");

  const control = opcode >= 8;
  if (control && !fin) throw new ProtocolError(1002, "Control frames cannot be fragmented");
  if (control && marker > 125) throw new ProtocolError(1002, "Control frame payload exceeds 125 bytes");

  let offset = 2;
  let payloadLength = marker;
  if (marker === 126) {
    if (buffer.length < offset + 2) return null;
    payloadLength = buffer.readUInt16BE(offset);
    offset += 2;
    if (payloadLength < 126) throw new ProtocolError(1002, "Non-minimal 16-bit payload length");
  } else if (marker === 127) {
    if (buffer.length < offset + 8) return null;
    const extended = buffer.readBigUInt64BE(offset);
    offset += 8;
    if ((extended & (1n << 63n)) !== 0n || extended < 65536n) {
      throw new ProtocolError(1002, "Invalid 64-bit payload length");
    }
    if (extended > BigInt(Number.MAX_SAFE_INTEGER)) throw new ProtocolError(1009, "Payload is too large");
    payloadLength = Number(extended);
  }

  if (control && payloadLength > 125) throw new ProtocolError(1002, "Control frame payload exceeds 125 bytes");
  if (payloadLength > maxPayload) throw new ProtocolError(1009, "Frame exceeds configured payload limit");

  let mask;
  if (masked) {
    if (buffer.length < offset + 4) return null;
    mask = buffer.subarray(offset, offset + 4);
    offset += 4;
  }
  const frameEnd = offset + payloadLength;
  if (buffer.length < frameEnd) return null;

  const payload = Buffer.from(buffer.subarray(offset, frameEnd));
  if (masked) {
    for (let i = 0; i < payload.length; i += 1) payload[i] ^= mask[i & 3];
  }
  return { fin, opcode, masked, payload, bytesConsumed: frameEnd };
}

/** Encode a server-to-client frame. Servers never mask their frames. */
export function encodeFrame(opcode, payload = Buffer.alloc(0), { fin = true } = {}) {
  if (!VALID_OPCODES.has(opcode)) throw new RangeError("unsupported WebSocket opcode");
  if (typeof payload === "string") payload = Buffer.from(payload, "utf8");
  if (!Buffer.isBuffer(payload)) payload = Buffer.from(payload);
  const control = opcode >= 8;
  if (control && (!fin || payload.length > 125)) throw new RangeError("invalid control frame");

  let header;
  if (payload.length < 126) {
    header = Buffer.from([(fin ? 0x80 : 0) | opcode, payload.length]);
  } else if (payload.length <= 0xffff) {
    header = Buffer.allocUnsafe(4);
    header[0] = (fin ? 0x80 : 0) | opcode;
    header[1] = 126;
    header.writeUInt16BE(payload.length, 2);
  } else {
    header = Buffer.allocUnsafe(10);
    header[0] = (fin ? 0x80 : 0) | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(payload.length), 2);
  }
  return Buffer.concat([header, payload]);
}
