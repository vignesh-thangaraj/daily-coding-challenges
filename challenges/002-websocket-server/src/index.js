import { pathToFileURL } from "node:url";
import { WebSocketServer } from "./server.js";

export { createHandshakeResponse, HandshakeError } from "./handshake.js";
export { encodeFrame, parseFrame, ProtocolError } from "./frame.js";
export { WebSocketConnection, isValidCloseCode } from "./connection.js";
export { WebSocketServer } from "./server.js";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 8080);
  const server = new WebSocketServer({ port });
  server.on("connection", (connection) => {
    connection.on("message", (message, binary) => connection.send(message, { binary }));
  });
  server.listen().then(({ port: listeningPort }) => {
    console.log(`WebSocket echo server listening on 127.0.0.1:${listeningPort}`);
  }).catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
