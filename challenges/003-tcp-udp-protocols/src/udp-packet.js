export const UDP_REQUEST = 1;
export const UDP_RESPONSE = 2;
export const UDP_HEADER_BYTES = 10;
export const UDP_MAX_DATAGRAM_BYTES = 1200;

const MAGIC = 0x5444; // "TD" identifies this teaching protocol inside a UDP payload.
const VERSION = 1;
const MAX_PAYLOAD = UDP_MAX_DATAGRAM_BYTES - UDP_HEADER_BYTES;

export function encodeUdpPacket({ type, requestId, payload = Buffer.alloc(0) }) {
  if (type !== UDP_REQUEST && type !== UDP_RESPONSE) throw new RangeError("unknown UDP packet type");
  if (!Number.isInteger(requestId) || requestId < 0 || requestId > 0xffffffff) {
    throw new RangeError("requestId must be an unsigned 32-bit integer");
  }
  if (!Buffer.isBuffer(payload)) payload = Buffer.from(payload);
  if (payload.length > MAX_PAYLOAD) throw new RangeError(`UDP payload exceeds ${MAX_PAYLOAD} bytes`);

  const packet = Buffer.allocUnsafe(UDP_HEADER_BYTES + payload.length);
  packet.writeUInt16BE(MAGIC, 0);
  packet[2] = VERSION;
  packet[3] = type;
  packet.writeUInt32BE(requestId, 4);
  packet.writeUInt16BE(payload.length, 8);
  payload.copy(packet, UDP_HEADER_BYTES);
  return packet;
}

export function decodeUdpPacket(packet) {
  if (!Buffer.isBuffer(packet)) throw new TypeError("UDP packet must be a Buffer");
  if (packet.length < UDP_HEADER_BYTES) throw new RangeError("truncated UDP header");
  if (packet.readUInt16BE(0) !== MAGIC) throw new RangeError("invalid UDP packet magic");
  if (packet[2] !== VERSION) throw new RangeError("unsupported UDP protocol version");
  const type = packet[3];
  if (type !== UDP_REQUEST && type !== UDP_RESPONSE) throw new RangeError("unknown UDP packet type");
  const payloadLength = packet.readUInt16BE(8);
  if (payloadLength > MAX_PAYLOAD) throw new RangeError("UDP payload exceeds datagram limit");
  if (packet.length !== UDP_HEADER_BYTES + payloadLength) throw new RangeError("UDP payload length does not match datagram");
  return {
    type,
    requestId: packet.readUInt32BE(4),
    payload: Buffer.from(packet.subarray(UDP_HEADER_BYTES)),
  };
}
