import test from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import { TcpEchoServer } from "../src/tcp-echo.js";
import { encodeTcpMessage, TcpMessageDecoder } from "../src/tcp-framing.js";

test("echoes framed TCP messages over a stream with fragmented and coalesced writes", async () => {
  const server = new TcpEchoServer({ port: 0 });
  const address = await server.listen();
  const socket = net.createConnection({ host: address.address, port: address.port });
  const decoder = new TcpMessageDecoder();
  const messages = [];
  const waiters = [];
  socket.on("data", (chunk) => {
    messages.push(...decoder.push(chunk));
    while (waiters.length && messages.length) waiters.shift()(messages.shift());
  });
  const readMessage = () => messages.length
    ? Promise.resolve(messages.shift())
    : new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("TCP echo timed out")), 1000);
      waiters.push((message) => { clearTimeout(timer); resolve(message); });
    });

  try {
    await new Promise((resolve, reject) => {
      socket.once("connect", resolve);
      socket.once("error", reject);
    });
    const first = encodeTcpMessage(Buffer.from("first"));
    const second = encodeTcpMessage(Buffer.from([0, 1, 2]));
    socket.write(first.subarray(0, 1));
    await new Promise((resolve) => setImmediate(resolve));
    socket.write(Buffer.concat([first.subarray(1), second]));
    assert.deepEqual(await readMessage(), Buffer.from("first"));
    assert.deepEqual(await readMessage(), Buffer.from([0, 1, 2]));
  } finally {
    socket.destroy();
    await server.close();
  }
});

test("destroys a TCP peer that declares a frame beyond the configured cap", async () => {
  const server = new TcpEchoServer({ port: 0, maxPayload: 4 });
  const address = await server.listen();
  const socket = net.createConnection({ host: address.address, port: address.port });
  try {
    await new Promise((resolve, reject) => {
      socket.once("connect", resolve);
      socket.once("error", reject);
    });
    const closed = new Promise((resolve) => socket.once("close", resolve));
    socket.write(Buffer.from([0, 0, 0, 5]));
    await closed;
  } finally {
    socket.destroy();
    await server.close();
  }
});
