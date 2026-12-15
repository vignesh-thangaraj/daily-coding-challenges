import net from "node:net";
import { EventEmitter } from "node:events";
import { createHandshakeResponse, HandshakeError } from "./handshake.js";
import { WebSocketConnection } from "./connection.js";

const HEADER_END = Buffer.from("\r\n\r\n");

export class WebSocketServer extends EventEmitter {
  #server;
  #options;
  #connections = new Set();

  constructor({ host = "127.0.0.1", port = 8080, maxHeaderBytes = 16 * 1024,
    maxFramePayload = 1024 * 1024, maxMessagePayload = 1024 * 1024, closeTimeoutMs = 1000 } = {}) {
    super();
    this.#options = { host, port, maxHeaderBytes, maxFramePayload, maxMessagePayload, closeTimeoutMs };
    if (!Number.isInteger(maxHeaderBytes) || maxHeaderBytes < 1) throw new RangeError("maxHeaderBytes must be positive");
    if (!Number.isInteger(maxFramePayload) || maxFramePayload < 0) throw new RangeError("maxFramePayload must be nonnegative");
    if (!Number.isInteger(maxMessagePayload) || maxMessagePayload < 0) throw new RangeError("maxMessagePayload must be nonnegative");
    if (!Number.isInteger(closeTimeoutMs) || closeTimeoutMs < 0) throw new RangeError("closeTimeoutMs must be nonnegative");
    this.#server = net.createServer((socket) => this.#upgrade(socket));
    this.#server.on("error", (error) => this.emit("error", error));
  }

  listen(port = this.#options.port, host = this.#options.host) {
    return new Promise((resolve, reject) => {
      const onError = (error) => { this.#server.off("listening", onListening); reject(error); };
      const onListening = () => { this.#server.off("error", onError); resolve(this.#server.address()); };
      this.#server.once("error", onError);
      this.#server.once("listening", onListening);
      this.#server.listen(port, host);
    });
  }

  address() {
    return this.#server.address();
  }

  close() {
    if (!this.#server.listening) return Promise.resolve();
    for (const connection of this.#connections) connection.close(1001, "Server shutting down");
    return new Promise((resolve, reject) => {
      this.#server.close((error) => error ? reject(error) : resolve());
    });
  }

  #upgrade(socket) {
    let request = Buffer.alloc(0);
    const onData = (chunk) => {
      request = request.length ? Buffer.concat([request, chunk]) : chunk;
      const end = request.indexOf(HEADER_END);
      if (end === -1) {
        if (request.length > this.#options.maxHeaderBytes) this.#reject(socket, 431, "Request Header Fields Too Large");
        return;
      }
      if (end + HEADER_END.length > this.#options.maxHeaderBytes) {
        this.#reject(socket, 431, "Request Header Fields Too Large");
        return;
      }

      socket.off("data", onData);
      const header = request.subarray(0, end + HEADER_END.length);
      const leftover = request.subarray(end + HEADER_END.length);
      try {
        socket.write(createHandshakeResponse(header));
        const connection = new WebSocketConnection(socket, {
          initialData: leftover,
          maxFramePayload: this.#options.maxFramePayload,
          maxMessagePayload: this.#options.maxMessagePayload,
          closeTimeoutMs: this.#options.closeTimeoutMs,
        });
        this.#connections.add(connection);
        connection.once("close", () => this.#connections.delete(connection));
        connection.on("error", (error) => this.emit("clientError", error));
        this.emit("connection", connection, { requestLine: header.toString("latin1").split("\r\n", 1)[0] });
      } catch (error) {
        if (error instanceof HandshakeError) this.#reject(socket, error.status, error.message, error.headers);
        else {
          socket.destroy();
          this.emit("clientError", error);
        }
      }
    };
    socket.on("data", onData);
    socket.on("error", (error) => {
      if (this.listenerCount("clientError") > 0) this.emit("clientError", error);
    });
  }

  #reject(socket, status, reason, headers = []) {
    socket.removeAllListeners("data");
    const body = `${status} ${reason}\n`;
    const response = [
      `HTTP/1.1 ${status} ${reason}`,
      "Connection: close",
      ...headers,
      `Content-Length: ${Buffer.byteLength(body)}`,
      "",
      body,
    ].join("\r\n");
    socket.end(response);
  }
}
