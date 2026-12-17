import net from "node:net";
import dgram from "node:dgram";
import { TcpEchoServer } from "../src/tcp-echo.js";
import { encodeTcpMessage, TcpMessageDecoder } from "../src/tcp-framing.js";
import { UdpEchoServer } from "../src/udp-echo.js";
import { decodeUdpPacket, encodeUdpPacket, UDP_REQUEST } from "../src/udp-packet.js";

class TcpPeer {
  #decoder = new TcpMessageDecoder();
  #queue = [];
  #waiters = [];

  constructor(socket) {
    this.socket = socket;
    socket.on("data", (chunk) => {
      for (const message of this.#decoder.push(chunk)) {
        const waiter = this.#waiters.shift();
        if (waiter) waiter(message);
        else this.#queue.push(message);
      }
    });
  }

  readMessage() {
    if (this.#queue.length) return Promise.resolve(this.#queue.shift());
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("TCP demo timed out")), 1500);
      this.#waiters.push((message) => { clearTimeout(timer); resolve(message); });
    });
  }
}

const tcp = new TcpEchoServer({ port: 0 });
const udp = new UdpEchoServer({ port: 0 });
let tcpPeer;
let udpClient;

try {
  const [tcpAddress, udpAddress] = await Promise.all([tcp.listen(), udp.listen()]);
  const tcpSocket = net.createConnection({ host: tcpAddress.address, port: tcpAddress.port });
  await new Promise((resolve, reject) => {
    tcpSocket.once("connect", resolve);
    tcpSocket.once("error", reject);
  });
  tcpPeer = new TcpPeer(tcpSocket);

  const splitFrame = encodeTcpMessage(Buffer.from("two writes, one TCP message"));
  tcpSocket.write(splitFrame.subarray(0, 3));
  await new Promise((resolve) => setImmediate(resolve));
  tcpSocket.write(splitFrame.subarray(3));
  console.log("1) TCP stream + 4-byte framing:", (await tcpPeer.readMessage()).toString());

  tcpSocket.write(Buffer.concat([
    encodeTcpMessage(Buffer.from("first")),
    encodeTcpMessage(Buffer.from("second")),
  ]));
  console.log("2) TCP coalesced frames:", `${(await tcpPeer.readMessage()).toString()}, ${(await tcpPeer.readMessage()).toString()}`);

  udpClient = dgram.createSocket("udp4");
  const response = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("UDP demo timed out")), 1500);
    udpClient.once("message", (bytes) => { clearTimeout(timer); resolve(decodeUdpPacket(bytes)); });
  });
  const request = encodeUdpPacket({ type: UDP_REQUEST, requestId: 7, payload: Buffer.from([0, 1, 255]) });
  udpClient.send(request, udpAddress.port, udpAddress.address);
  const reply = await response;
  console.log("3) UDP datagram + request ID:", `id=${reply.requestId}, bytes=${reply.payload.toString("hex")}`);
  console.log("   Each UDP send is one datagram; delivery and order are not guaranteed.");
} finally {
  tcpPeer?.socket.destroy();
  udpClient?.close();
  await Promise.all([tcp.close(), udp.close()]);
}
