import dgram from "node:dgram";
import { EventEmitter } from "node:events";
import { decodeUdpPacket, encodeUdpPacket, UDP_REQUEST, UDP_RESPONSE } from "./udp-packet.js";

export class UdpEchoServer extends EventEmitter {
  #socket;
  #host;
  #port;
  #bound = false;

  constructor({ host = "127.0.0.1", port = 0 } = {}) {
    super();
    this.#host = host;
    this.#port = port;
    this.#socket = dgram.createSocket("udp4");
    this.#socket.on("message", (message, remote) => this.#receive(message, remote));
    this.#socket.on("error", (error) => {
      if (this.listenerCount("error")) this.emit("error", error);
    });
  }

  listen(port = this.#port, host = this.#host) {
    return new Promise((resolve, reject) => {
      const onError = (error) => { this.#socket.off("listening", onListening); reject(error); };
      const onListening = () => {
        this.#bound = true;
        this.#socket.off("error", onError);
        resolve(this.#socket.address());
      };
      this.#socket.once("error", onError);
      this.#socket.once("listening", onListening);
      this.#socket.bind(port, host);
    });
  }

  close() {
    if (!this.#bound) return Promise.resolve();
    return new Promise((resolve) => this.#socket.close(() => {
      this.#bound = false;
      resolve();
    }));
  }

  #receive(bytes, remote) {
    let packet;
    try {
      packet = decodeUdpPacket(bytes);
    } catch (error) {
      if (this.listenerCount("protocolError")) this.emit("protocolError", error, remote);
      return; // UDP has no connection to close; malformed datagrams are dropped.
    }
    if (packet.type !== UDP_REQUEST) return;
    const response = encodeUdpPacket({ type: UDP_RESPONSE, requestId: packet.requestId, payload: packet.payload });
    this.#socket.send(response, remote.port, remote.address, (error) => {
      if (error && this.listenerCount("error")) this.emit("error", error);
    });
  }
}
