import { pathToFileURL } from "node:url";

export { encodeTcpMessage, TcpMessageDecoder } from "./tcp-framing.js";
export { TcpEchoServer } from "./tcp-echo.js";
export { decodeUdpPacket, encodeUdpPacket, UDP_REQUEST, UDP_RESPONSE, UDP_MAX_DATAGRAM_BYTES } from "./udp-packet.js";
export { UdpEchoServer } from "./udp-echo.js";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { TcpEchoServer } = await import("./tcp-echo.js");
  const { UdpEchoServer } = await import("./udp-echo.js");
  const tcp = new TcpEchoServer({ port: Number(process.env.TCP_PORT ?? 9000) });
  const udp = new UdpEchoServer({ port: Number(process.env.UDP_PORT ?? 9001) });
  const [tcpAddress, udpAddress] = await Promise.all([tcp.listen(), udp.listen()]);
  console.log(`TCP echo: ${tcpAddress.address}:${tcpAddress.port} (4-byte length prefix)`);
  console.log(`UDP echo: ${udpAddress.address}:${udpAddress.port} (datagram request IDs)`);
  const shutdown = async () => {
    await Promise.all([tcp.close(), udp.close()]);
    process.exit(0);
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}
