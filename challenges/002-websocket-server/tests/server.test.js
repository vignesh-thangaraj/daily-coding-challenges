import test from "node:test";
import assert from "node:assert/strict";
import { WebSocketServer } from "../src/server.js";
import { encodeFrame } from "../src/frame.js";
import { RawWebSocketClient, clientFrame, upgradeRequest } from "./helpers/raw-client.js";

async function startEchoServer(options = {}) {
  const server = new WebSocketServer({ port: 0, ...options });
  server.on("connection", (connection) => {
    connection.on("message", (message, binary) => connection.send(message, { binary }));
  });
  const address = await server.listen();
  return { server, address };
}

async function assertCloseCode(client, code) {
  const frame = await client.readFrame();
  assert.equal(frame.opcode, 8);
  assert.equal(frame.payload.readUInt16BE(0), code);
  client.send(clientFrame(8, frame.payload));
}

test("upgrades raw TCP, preserves bytes after HTTP headers, and echoes text and binary data", async () => {
  const { server, address } = await startEchoServer();
  const client = await RawWebSocketClient.connect(address);
  try {
    client.send(Buffer.concat([Buffer.from(upgradeRequest()), clientFrame(1, "hello")]));
    const response = (await client.readUntil("\r\n\r\n")).toString("latin1");
    assert.match(response, /^HTTP\/1\.1 101 Switching Protocols/m);
    assert.match(response, /Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK\+xOo=/);
    const text = await client.readFrame();
    assert.equal(text.opcode, 1);
    assert.equal(text.payload.toString("utf8"), "hello");

    const binaryPayload = Buffer.from([0, 255, 16, 0]);
    client.send(clientFrame(2, binaryPayload));
    const binary = await client.readFrame();
    assert.equal(binary.opcode, 2);
    assert.deepEqual(binary.payload, binaryPayload);

    client.send(clientFrame(8, Buffer.from([0x03, 0xe8])));
    const close = await client.readFrame();
    assert.equal(close.opcode, 8);
    assert.equal(close.payload.readUInt16BE(0), 1000);
  } finally {
    client.destroy();
    await server.close();
  }
});

test("handles fragmented messages with an interleaved ping and tolerates TCP chunk boundaries", async () => {
  const { server, address } = await startEchoServer();
  const client = await RawWebSocketClient.connect(address);
  try {
    client.send(Buffer.from(upgradeRequest()));
    assert.match((await client.readUntil("\r\n\r\n")).toString(), /^HTTP\/1\.1 101/m);
    const fragments = Buffer.concat([
      clientFrame(1, "hel", { fin: false }),
      clientFrame(9, "probe"),
      clientFrame(0, "lo"),
    ]);
    client.send(fragments.subarray(0, 7));
    await new Promise((resolve) => setImmediate(resolve));
    client.send(fragments.subarray(7));
    const pong = await client.readFrame();
    const message = await client.readFrame();
    assert.equal(pong.opcode, 10);
    assert.equal(pong.payload.toString(), "probe");
    assert.equal(message.opcode, 1);
    assert.equal(message.payload.toString(), "hello");
  } finally {
    client.destroy();
    await server.close();
  }
});

test("rejects invalid upgrades and enforces the required client mask and size limit", async () => {
  const { server, address } = await startEchoServer({ maxFramePayload: 8, closeTimeoutMs: 100 });
  const badHandshake = await RawWebSocketClient.connect(address);
  try {
    badHandshake.send(Buffer.from(upgradeRequest({ "Sec-WebSocket-Version": "12" })));
    const response = (await badHandshake.readUntil("\r\n\r\n")).toString("latin1");
    assert.match(response, /^HTTP\/1\.1 426 Upgrade Required/m);
    assert.match(response, /Sec-WebSocket-Version: 13/);
  } finally {
    badHandshake.destroy();
  }

  const unmaskedClient = await RawWebSocketClient.connect(address);
  try {
    unmaskedClient.send(Buffer.from(upgradeRequest()));
    await unmaskedClient.readUntil("\r\n\r\n");
    unmaskedClient.send(encodeFrame(1, "unmasked"));
    await assertCloseCode(unmaskedClient, 1002);
  } finally {
    unmaskedClient.destroy();
  }

  const largeClient = await RawWebSocketClient.connect(address);
  try {
    largeClient.send(Buffer.from(upgradeRequest()));
    await largeClient.readUntil("\r\n\r\n");
    largeClient.send(clientFrame(1, "123456789"));
    await assertCloseCode(largeClient, 1009);
  } finally {
    largeClient.destroy();
    await server.close();
  }
});

test("rejects malformed UTF-8 and completes a server-initiated close handshake", async () => {
  const { server, address } = await startEchoServer({ closeTimeoutMs: 100 });
  const client = await RawWebSocketClient.connect(address);
  try {
    client.send(Buffer.from(upgradeRequest()));
    await client.readUntil("\r\n\r\n");
    client.send(clientFrame(1, Buffer.from([0xff])));
    await assertCloseCode(client, 1007);

    client.destroy();
    const shutdownClient = await RawWebSocketClient.connect(address);
    shutdownClient.send(Buffer.from(upgradeRequest()));
    await shutdownClient.readUntil("\r\n\r\n");
    const stopping = server.close();
    const close = await shutdownClient.readFrame();
    assert.equal(close.opcode, 8);
    assert.equal(close.payload.readUInt16BE(0), 1001);
    shutdownClient.send(clientFrame(8, close.payload));
    await stopping;
    shutdownClient.destroy();
  } finally {
    await server.close();
  }
});
