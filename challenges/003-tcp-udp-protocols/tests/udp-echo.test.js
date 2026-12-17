import test from "node:test";
import assert from "node:assert/strict";
import dgram from "node:dgram";
import { UdpEchoServer } from "../src/udp-echo.js";
import { decodeUdpPacket, encodeUdpPacket, UDP_REQUEST, UDP_RESPONSE } from "../src/udp-packet.js";

test("echoes one application packet per UDP datagram and preserves the request ID", async () => {
  const server = new UdpEchoServer({ port: 0 });
  const address = await server.listen();
  const client = dgram.createSocket("udp4");
  try {
    const responsePromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("UDP echo timed out")), 1000);
      client.once("message", (bytes) => { clearTimeout(timer); resolve(decodeUdpPacket(bytes)); });
    });
    const request = encodeUdpPacket({ type: UDP_REQUEST, requestId: 42, payload: Buffer.from([0, 255, 7]) });
    client.send(request, address.port, address.address);
    const response = await responsePromise;
    assert.equal(response.type, UDP_RESPONSE);
    assert.equal(response.requestId, 42);
    assert.deepEqual(response.payload, Buffer.from([0, 255, 7]));
  } finally {
    client.close();
    await server.close();
  }
});

test("drops malformed datagrams without creating connection state", async () => {
  const server = new UdpEchoServer({ port: 0 });
  const address = await server.listen();
  const client = dgram.createSocket("udp4");
  try {
    let received = false;
    client.on("message", () => { received = true; });
    client.send(Buffer.from([1, 2, 3]), address.port, address.address);
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.equal(received, false);
  } finally {
    client.close();
    await server.close();
  }
});
