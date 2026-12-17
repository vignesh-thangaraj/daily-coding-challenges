import test from "node:test";
import assert from "node:assert/strict";
import { encodeTcpMessage, TcpMessageDecoder } from "../src/tcp-framing.js";

test("decodes TCP messages when both header and payload cross chunk boundaries", () => {
  const frame = encodeTcpMessage(Buffer.from("stream"));
  const decoder = new TcpMessageDecoder();
  assert.deepEqual(decoder.push(frame.subarray(0, 2)), []);
  assert.equal(decoder.bufferedBytes, 2);
  assert.deepEqual(decoder.push(frame.subarray(2, 6)), []);
  assert.deepEqual(decoder.push(frame.subarray(6)), [Buffer.from("stream")]);
  assert.equal(decoder.bufferedBytes, 0);
});

test("decodes multiple and empty messages from one TCP chunk", () => {
  const decoder = new TcpMessageDecoder();
  const wire = Buffer.concat([
    encodeTcpMessage(Buffer.alloc(0)),
    encodeTcpMessage(Buffer.from([0, 1, 2])),
    encodeTcpMessage(Buffer.from("end")),
  ]);
  assert.deepEqual(decoder.push(wire), [Buffer.alloc(0), Buffer.from([0, 1, 2]), Buffer.from("end")]);
});

test("rejects invalid limits, non-Buffer chunks, and declared oversized messages", () => {
  assert.throws(() => new TcpMessageDecoder({ maxPayload: -1 }), /maxPayload/);
  const decoder = new TcpMessageDecoder({ maxPayload: 4 });
  assert.throws(() => decoder.push("bytes"), /Buffers/);
  assert.throws(() => decoder.push(Buffer.from([0, 0, 0, 5])), /exceeds limit/);
});
