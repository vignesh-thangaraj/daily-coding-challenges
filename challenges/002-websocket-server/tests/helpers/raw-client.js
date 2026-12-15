import net from "node:net";
import { encodeFrame, parseFrame } from "../../src/frame.js";

export function clientFrame(opcode, payload = Buffer.alloc(0), { fin = true, mask = [1, 2, 3, 4] } = {}) {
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

export class RawWebSocketClient {
  #buffer = Buffer.alloc(0);

  constructor(socket) {
    this.socket = socket;
    socket.on("data", (chunk) => {
      this.#buffer = this.#buffer.length ? Buffer.concat([this.#buffer, chunk]) : chunk;
    });
  }

  static async connect(address) {
    const socket = net.createConnection({ host: address.address, port: address.port });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("TCP connect timed out")), 1500);
      socket.once("connect", () => { clearTimeout(timer); resolve(); });
      socket.once("error", (error) => { clearTimeout(timer); reject(error); });
    });
    return new RawWebSocketClient(socket);
  }

  send(bytes) {
    this.socket.write(bytes);
  }

  async #moreData() {
    if (this.socket.destroyed || this.socket.readableEnded) throw new Error("socket closed before expected data arrived");
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => done(new Error("socket read timed out")), 1500);
      const onData = () => done();
      const onError = (error) => done(error);
      const onClose = () => done(new Error("socket closed before expected data arrived"));
      const done = (error) => {
        clearTimeout(timer);
        this.socket.off("data", onData);
        this.socket.off("error", onError);
        this.socket.off("close", onClose);
        error ? reject(error) : resolve();
      };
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
      await this.#moreData();
    }
  }

  async readFrame() {
    while (true) {
      const frame = parseFrame(this.#buffer, { maskPolicy: "forbidden" });
      if (frame) {
        this.#buffer = this.#buffer.subarray(frame.bytesConsumed);
        return frame;
      }
      await this.#moreData();
    }
  }

  destroy() {
    this.socket.destroy();
  }
}

export function upgradeRequest(overrides = {}) {
  const headers = {
    Host: "127.0.0.1",
    Upgrade: "websocket",
    Connection: "Upgrade",
    "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==",
    "Sec-WebSocket-Version": "13",
    ...overrides,
  };
  return `GET /chat HTTP/1.1\r\n${Object.entries(headers).map(([key, value]) => `${key}: ${value}\r\n`).join("")}\r\n`;
}
