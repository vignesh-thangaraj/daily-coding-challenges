import test from "node:test";
import assert from "node:assert/strict";
import { encodeFrame, parseFrame, ProtocolError } from "../src/frame.js";

function clientFrame(opcode, payload = Buffer.alloc(0), { fin = true, mask = [1, 2, 3, 4] } = {}) {
  if (!Buffer.isBuffer(payload)) payload = Buffer.from(payload);
  const plain = encodeFrame(opcode, payload, { fin });
  const headerLength = plain[1] === 126 ? 4 : plain[1] === 127 ? 10 : 2;
  const header = Buffer.from(plain.subarray(0, headerLength));
  header[1] |= 0x80;
  const key = Buffer.from(mask);
  const body = Buffer.from(payload);
  for (let i = 0; i < body.length; i += 1) body[i] ^= key[i & 3];
  return Buffer.concat([header, key, body]);
}

test("encodes server frames without masking and parses masked client frames", () => {
  const wire = clientFrame(1, "hello");
  const parsed = parseFrame(wire);
  assert.equal(parsed.opcode, 1);
  assert.equal(parsed.masked, true);
  assert.equal(parsed.payload.toString(), "hello");
  assert.equal(parsed.bytesConsumed, wire.length);
  assert.equal(parseFrame(encodeFrame(1, "hello"), { maskPolicy: "forbidden" }).masked, false);
});

test("uses the canonical 7-bit, 16-bit, and 64-bit length forms", () => {
  for (const size of [125, 126, 65535, 65536]) {
    const payload = Buffer.alloc(size, 0x61);
    const wire = clientFrame(2, payload);
    const parsed = parseFrame(wire, { maxPayload: 70000 });
    assert.equal(parsed.payload.length, size);
    assert.deepEqual(parsed.payload, payload);
  }
});

test("returns null for every incomplete prefix of a frame", () => {
  const wire = clientFrame(2, Buffer.alloc(126, 9));
  for (let end = 0; end < wire.length; end += 1) {
    assert.equal(parseFrame(wire.subarray(0, end)), null, `prefix length ${end}`);
  }
  assert.ok(parseFrame(wire));
});

test("parses one frame at a time from coalesced TCP data", () => {
  const first = clientFrame(1, "one");
  const second = clientFrame(1, "two");
  const joined = Buffer.concat([first, second]);
  const parsedFirst = parseFrame(joined);
  const parsedSecond = parseFrame(joined.subarray(parsedFirst.bytesConsumed));
  assert.equal(parsedFirst.payload.toString(), "one");
  assert.equal(parsedSecond.payload.toString(), "two");
});

test("rejects unmasked client data, RSV bits, invalid lengths, and oversized frames", () => {
  assert.throws(() => parseFrame(encodeFrame(1, "x")), (error) => error instanceof ProtocolError && error.closeCode === 1002);
  const reserved = clientFrame(1, "x");
  reserved[0] |= 0x40;
  assert.throws(() => parseFrame(reserved), /Reserved bits/);
  assert.throws(() => parseFrame(Buffer.from([0x81, 0x7e, 0, 1]), { maskPolicy: "optional" }), /Non-minimal/);
  assert.throws(() => parseFrame(clientFrame(1, "too long"), { maxPayload: 3 }),
    (error) => error instanceof ProtocolError && error.closeCode === 1009);
});

test("rejects fragmented or oversized control frames", () => {
  const fragmentedPing = clientFrame(9, "x");
  fragmentedPing[0] &= 0x7f;
  assert.throws(() => parseFrame(fragmentedPing), /cannot be fragmented/);
  const longControl = Buffer.from([0x89, 0x7e, 0, 126]);
  assert.throws(() => parseFrame(longControl, { maskPolicy: "optional" }), /Control frame/);
});

test("forbids server masks when requested", () => {
  const masked = clientFrame(1, "x");
  assert.throws(() => parseFrame(masked, { maskPolicy: "forbidden" }), /must not be masked/);
});
