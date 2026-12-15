import net from "node:net";
import { randomBytes } from "node:crypto";
import { WebSocketServer } from "../src/server.js";
import { encodeFrame, parseFrame } from "../src/frame.js";

function maskedClientFrame(opcode, payload = Buffer.alloc(0), fin = true) {
  if (!Buffer.isBuffer(payload)) payload = Buffer.from(payload);
  const plain = encodeFrame(opcode, payload, { fin });
  const headerLength = plain[1] === 126 ? 4 : plain[1] === 127 ? 10 : 2;
  const header = Buffer.from(plain.subarray(0, headerLength));
  header[1] |= 0x80;
  const mask = randomBytes(4);
  const body = Buffer.from(payload);
  for (let i = 0; i < body.length; i += 1) body[i] ^= mask[i & 3];
  return Buffer.concat([header, mask, body]);
}

class DemoPeer {
  #buffer = Buffer.alloc(0);

  constructor(socket) {
    this.socket = socket;
    socket.on("data", (chunk) => {
      this.#buffer = this.#buffer.length ? Buffer.concat([this.#buffer, chunk]) : chunk;
    });
  }

  async #wait() {
    if (this.socket.destroyed || this.socket.readableEnded) throw new Error("server closed the connection early");
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => done(new Error("demo read timed out")), 1500);
      const done = (error) => {
        clearTimeout(timer);
        this.socket.off("data", onData);
        this.socket.off("error", onError);
        this.socket.off("close", onClose);
        error ? reject(error) : resolve();
      };
      const onData = () => done();
      const onError = (error) => done(error);
      const onClose = () => done(new Error("server closed the connection early"));
      this.socket.once("data", onData);
      this.socket.once("error", onError);
      this.socket.once("close", onClose);
    });
  }

  async readUntil(delimiter) {
    const marker = Buffer.from(delimiter);
    while (true) {
      const index = this.#buffer.indexOf(marker);
      if (index !== -1) {
        const end = index + marker.length;
        const result = this.#buffer.subarray(0, end);
        this.#buffer = this.#buffer.subarray(end);
        return result;
      }
      await this.#wait();
    }
  }

  async readFrame() {
    while (true) {
      const frame = parseFrame(this.#buffer, { maskPolicy: "forbidden" });
      if (frame) {
        this.#buffer = this.#buffer.subarray(frame.bytesConsumed);
        return frame;
      }
      await this.#wait();
    }
  }
}

const server = new WebSocketServer({ port: 0 });
server.on("connection", (connection) => {
  connection.on("message", (message, binary) => connection.send(message, { binary }));
});

let peer;
try {
  const address = await server.listen();
  const socket = net.createConnection({ host: address.address, port: address.port });
  await new Promise((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("error", reject);
  });
  peer = new DemoPeer(socket);

  const key = "dGhlIHNhbXBsZSBub25jZQ==";
  const request = [
    "GET /demo HTTP/1.1",
    `Host: ${address.address}:${address.port}`,
    "Upgrade: websocket",
    "Connection: Upgrade",
    `Sec-WebSocket-Key: ${key}`,
    "Sec-WebSocket-Version: 13",
    "",
    "",
  ].join("\r\n");
  socket.write(request);
  const response = (await peer.readUntil("\r\n\r\n")).toString("latin1");
  console.log("1) HTTP upgrade:", response.split("\r\n", 1)[0]);

  socket.write(maskedClientFrame(1, "hello, server"));
  console.log("2) Text echo:", (await peer.readFrame()).payload.toString("utf8"));

  socket.write(maskedClientFrame(9, "are you there?"));
  const pong = await peer.readFrame();
  console.log("3) Ping / pong:", pong.opcode === 10 ? pong.payload.toString("utf8") : "unexpected response");

  socket.write(Buffer.concat([
    maskedClientFrame(1, "frag", false),
    maskedClientFrame(9, "between fragments"),
    maskedClientFrame(0, "mented"),
  ]));
  const interleavedPong = await peer.readFrame();
  const fragmentedEcho = await peer.readFrame();
  console.log("4) Fragment + control interleaving:", `${interleavedPong.payload.toString()} → ${fragmentedEcho.payload.toString()}`);

  socket.write(maskedClientFrame(8, Buffer.from([0x03, 0xe8])));
  const close = await peer.readFrame();
  console.log("5) Close handshake:", `code ${close.payload.readUInt16BE(0)} echoed`);
  socket.destroy();
} finally {
  peer?.socket.destroy();
  await server.close();
}
