import net from "node:net";
import { EventEmitter } from "node:events";
import { encodeTcpMessage, TcpMessageDecoder } from "./tcp-framing.js";

export class TcpEchoServer extends EventEmitter {
  #server;
  #sockets = new Set();
  #maxPayload;

  constructor({ host = "127.0.0.1", port = 0, maxPayload = 1024 * 1024 } = {}) {
    super();
    this.#maxPayload = maxPayload;
    this.#server = net.createServer((socket) => this.#accept(socket));
    this.#server.on("error", (error) => this.emit("error", error));
    this.host = host;
    this.port = port;
  }

  listen(port = this.port, host = this.host) {
    return new Promise((resolve, reject) => {
      const onError = (error) => { this.#server.off("listening", onListening); reject(error); };
      const onListening = () => { this.#server.off("error", onError); resolve(this.#server.address()); };
      this.#server.once("error", onError);
      this.#server.once("listening", onListening);
      this.#server.listen(port, host);
    });
  }

  close() {
    if (!this.#server.listening) return Promise.resolve();
    for (const socket of this.#sockets) socket.destroy();
    return new Promise((resolve, reject) => {
      this.#server.close((error) => error ? reject(error) : resolve());
    });
  }

  #accept(socket) {
    const decoder = new TcpMessageDecoder({ maxPayload: this.#maxPayload });
    this.#sockets.add(socket);
    socket.once("close", () => this.#sockets.delete(socket));
    socket.on("data", (chunk) => {
      try {
        for (const message of decoder.push(chunk)) socket.write(encodeTcpMessage(message));
      } catch (error) {
        if (this.listenerCount("protocolError")) this.emit("protocolError", error);
        socket.destroy();
      }
    });
    socket.on("error", (error) => {
      if (this.listenerCount("clientError")) this.emit("clientError", error);
    });
  }
}
