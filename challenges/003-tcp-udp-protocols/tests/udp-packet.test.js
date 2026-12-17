import test from "node:test";
import assert from "node:assert/strict";
import {
  decodeUdpPacket,
  encodeUdpPacket,
  UDP_MAX_DATAGRAM_BYTES,
  UDP_REQUEST,
  UDP_RESPONSE,
} from "../src/udp-packet.js";

test("round-trips empty and binary UDP payloads with a request ID", () => {
  for (const payload of [Buffer.alloc(0), Buffer.from([0, 255, 1, 0])]) {
    const encoded = encodeUdpPacket({ type: UDP_REQUEST, requestId: 0xfedcba98, payload });
    const decoded = decodeUdpPacket(encoded);
    assert.equal(decoded.type, UDP_REQUEST);
    assert.equal(decoded.requestId, 0xfedcba98);
    assert.deepEqual(decoded.payload, payload);
  }
});

test("encodes a datagram no larger than the conservative 1200-byte limit", () => {
  const encoded = encodeUdpPacket({ type: UDP_RESPONSE, requestId: 1, payload: Buffer.alloc(UDP_MAX_DATAGRAM_BYTES - 10) });
  assert.equal(encoded.length, UDP_MAX_DATAGRAM_BYTES);
  assert.throws(() => encodeUdpPacket({ type: UDP_REQUEST, requestId: 1, payload: Buffer.alloc(UDP_MAX_DATAGRAM_BYTES) }), /exceeds/);
});

test("rejects bad headers, unknown versions or types, and mismatched lengths", () => {
  const packet = encodeUdpPacket({ type: UDP_REQUEST, requestId: 9, payload: "x" });
  assert.throws(() => decodeUdpPacket(packet.subarray(0, 9)), /truncated/);
  const badMagic = Buffer.from(packet);
  badMagic[0] = 0;
  assert.throws(() => decodeUdpPacket(badMagic), /magic/);
  const badVersion = Buffer.from(packet);
  badVersion[2] = 2;
  assert.throws(() => decodeUdpPacket(badVersion), /version/);
  const badType = Buffer.from(packet);
  badType[3] = 9;
  assert.throws(() => decodeUdpPacket(badType), /type/);
  assert.throws(() => decodeUdpPacket(Buffer.concat([packet, Buffer.from([0])])), /does not match/);
});

test("rejects invalid packet fields before encoding", () => {
  assert.throws(() => encodeUdpPacket({ type: 8, requestId: 1 }), /type/);
  assert.throws(() => encodeUdpPacket({ type: UDP_REQUEST, requestId: -1 }), /requestId/);
});
