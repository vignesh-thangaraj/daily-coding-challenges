import { EventEmitter } from "node:events";
import { TextDecoder } from "node:util";
import { encodeFrame, parseFrame, ProtocolError } from "./frame.js";

const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

export function isValidCloseCode(code) {
  return code === 1000 || (code >= 1001 && code <= 1014 && ![1004, 1005, 1006].includes(code)) ||
    (code >= 3000 && code <= 4999);
}

export class WebSocketConnection extends EventEmitter {
  #socket;
  #buffer = Buffer.alloc(0);
  #state = "OPEN";
  #closeTimer;
  #closeTimeoutMs;
  #maxFramePayload;
  #maxMessagePayload;
  #fragmentOpcode = null;
  #fragmentParts = [];
  #fragmentBytes = 0;
  #closeInfo = { code: 1006, reason: "" };

  constructor(socket, { initialData = Buffer.alloc(0), maxFramePayload = 1024 * 1024,
    maxMessagePayload = 1024 * 1024, closeTimeoutMs = 1000 } = {}) {
    super();
    this.#socket = socket;
    this.#maxFramePayload = maxFramePayload;
    this.#maxMessagePayload = maxMessagePayload;
    this.#closeTimeoutMs = closeTimeoutMs;
    socket.setNoDelay(true);
    socket.on("data", (chunk) => this.#receiveBytes(chunk));
    socket.on("end", () => {
      if (this.#state === "OPEN") this.#state = "CLOSING";
    });
    socket.on("error", (error) => {
      if (this.listenerCount("error") > 0) this.emit("error", error);
    });
    socket.on("close", () => {
      clearTimeout(this.#closeTimer);
      this.#state = "CLOSED";
      this.emit("close", this.#closeInfo.code, this.#closeInfo.reason);
    });
    // Give the server's synchronous `connection` event a chance to attach message listeners first.
    if (initialData.length) queueMicrotask(() => this.#receiveBytes(initialData));
  }

  get readyState() {
    return this.#state;
  }

  send(data, { binary = Buffer.isBuffer(data) } = {}) {
    if (this.#state !== "OPEN") throw new Error("connection is not open");
    if (binary && !Buffer.isBuffer(data)) data = Buffer.from(data);
    const opcode = binary ? 2 : 1;
    const payload = binary ? data : Buffer.from(String(data), "utf8");
    if (payload.length > this.#maxMessagePayload) throw new RangeError("message exceeds configured payload limit");
    if (!binary) {
      try { decoder.decode(payload); } catch { throw new TypeError("text messages must contain valid UTF-8"); }
    }
    this.#socket.write(encodeFrame(opcode, payload));
  }

  ping(payload = Buffer.alloc(0)) {
    if (this.#state !== "OPEN") throw new Error("connection is not open");
    const bytes = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
    if (bytes.length > 125) throw new RangeError("ping payload exceeds 125 bytes");
    this.#socket.write(encodeFrame(9, bytes));
  }

  close(code = 1000, reason = "") {
    if (this.#state !== "OPEN") return;
    if (!isValidCloseCode(code)) throw new RangeError("invalid WebSocket close code");
    const reasonBytes = Buffer.from(reason, "utf8");
    if (reasonBytes.length > 123) throw new RangeError("close reason exceeds 123 UTF-8 bytes");
    const payload = Buffer.allocUnsafe(2 + reasonBytes.length);
    payload.writeUInt16BE(code, 0);
    reasonBytes.copy(payload, 2);
    this.#closeInfo = { code, reason };
    this.#state = "CLOSING";
    this.#socket.write(encodeFrame(8, payload));
    this.#armCloseTimeout();
  }

  terminate() {
    if (this.#state !== "CLOSED") this.#socket.destroy();
  }

  #armCloseTimeout() {
    clearTimeout(this.#closeTimer);
    this.#closeTimer = setTimeout(() => this.#socket.destroy(), this.#closeTimeoutMs);
    this.#closeTimer.unref?.();
  }

  #receiveBytes(chunk) {
    if (this.#state === "CLOSED") return;
    this.#buffer = this.#buffer.length ? Buffer.concat([this.#buffer, chunk]) : chunk;
    try {
      while (this.#buffer.length >= 2) {
        const frame = parseFrame(this.#buffer, { maxPayload: this.#maxFramePayload });
        if (!frame) break;
        this.#buffer = this.#buffer.subarray(frame.bytesConsumed);
        this.#handleFrame(frame);
        if (this.#state !== "OPEN") return;
      }
    } catch (error) {
      if (error instanceof ProtocolError) this.#fail(error.closeCode, error.message);
      else if (this.listenerCount("error") > 0) this.emit("error", error);
      else this.terminate();
    }
  }

  #handleFrame(frame) {
    switch (frame.opcode) {
      case 8: this.#receiveClose(frame.payload); return;
      case 9: this.#socket.write(encodeFrame(10, frame.payload)); return;
      case 10: this.emit("pong", frame.payload); return;
      case 0:
        if (this.#fragmentOpcode === null) throw new ProtocolError(1002, "Unexpected continuation frame");
        this.#appendFragment(frame);
        if (frame.fin) this.#finishFragments();
        return;
      case 1:
      case 2:
        if (this.#fragmentOpcode !== null) throw new ProtocolError(1002, "New data frame during fragmented message");
        if (frame.fin) this.#deliverMessage(frame.opcode, frame.payload);
        else {
          this.#fragmentOpcode = frame.opcode;
          this.#fragmentParts = [];
          this.#fragmentBytes = 0;
          this.#appendFragment(frame);
        }
        return;
      default: throw new ProtocolError(1002, "Unsupported opcode");
    }
  }

  #appendFragment(frame) {
    this.#fragmentBytes += frame.payload.length;
    if (this.#fragmentBytes > this.#maxMessagePayload) throw new ProtocolError(1009, "Message exceeds configured payload limit");
    this.#fragmentParts.push(frame.payload);
  }

  #finishFragments() {
    const opcode = this.#fragmentOpcode;
    const payload = Buffer.concat(this.#fragmentParts, this.#fragmentBytes);
    this.#fragmentOpcode = null;
    this.#fragmentParts = [];
    this.#fragmentBytes = 0;
    this.#deliverMessage(opcode, payload);
  }

  #deliverMessage(opcode, payload) {
    if (payload.length > this.#maxMessagePayload) throw new ProtocolError(1009, "Message exceeds configured payload limit");
    if (opcode === 2) {
      this.emit("message", payload, true);
      return;
    }
    let message;
    try {
      message = decoder.decode(payload);
    } catch {
      throw new ProtocolError(1007, "Text message is not valid UTF-8");
    }
    this.emit("message", message, false);
  }

  #receiveClose(payload) {
    if (payload.length === 1) throw new ProtocolError(1002, "Close payload cannot contain one byte");
    let code = null;
    let reason = "";
    if (payload.length >= 2) {
      code = payload.readUInt16BE(0);
      if (!isValidCloseCode(code)) throw new ProtocolError(1002, "Invalid close code");
      try { reason = decoder.decode(payload.subarray(2)); }
      catch { throw new ProtocolError(1007, "Close reason is not valid UTF-8"); }
    }
    this.#closeInfo = { code: code ?? 1005, reason };
    if (this.#state === "OPEN") {
      this.#state = "CLOSING";
      this.#socket.write(encodeFrame(8, payload));
    }
    clearTimeout(this.#closeTimer);
    this.#socket.end();
  }

  #fail(code, reason) {
    if (this.#state === "OPEN") this.close(code, reason.slice(0, 80));
  }
}
