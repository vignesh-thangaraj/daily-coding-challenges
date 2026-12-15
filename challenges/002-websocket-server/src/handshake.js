import { createHash } from "node:crypto";

const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

export class HandshakeError extends Error {
  constructor(status, reason, headers = []) {
    super(reason);
    this.name = "HandshakeError";
    this.status = status;
    this.headers = headers;
  }
}

export function createHandshakeResponse(requestBytes) {
  const text = Buffer.isBuffer(requestBytes) ? requestBytes.toString("latin1") : String(requestBytes);
  const lines = text.split("\r\n");
  const requestLine = lines.shift();
  if (!/^GET [^ ]+ HTTP\/1\.1$/.test(requestLine ?? "")) {
    throw new HandshakeError(400, "Bad Request");
  }

  const headers = new Map();
  for (const line of lines) {
    if (line === "") break;
    if (/^[ \t]/.test(line)) throw new HandshakeError(400, "Bad Request");
    const colon = line.indexOf(":");
    if (colon <= 0) throw new HandshakeError(400, "Bad Request");
    const name = line.slice(0, colon).trim().toLowerCase();
    if (!/^[!#$%&'*+.^_`|~0-9a-z-]+$/.test(name)) throw new HandshakeError(400, "Bad Request");
    const value = line.slice(colon + 1).trim();
    const values = headers.get(name) ?? [];
    values.push(value);
    headers.set(name, values);
  }

  const values = (name) => headers.get(name) ?? [];
  const joined = (name) => values(name).join(",").toLowerCase();
  if (values("host").length !== 1 || values("host")[0].length === 0 || values("sec-websocket-key").length !== 1) {
    throw new HandshakeError(400, "Bad Request");
  }
  if (!joined("upgrade").split(",").map((part) => part.trim()).includes("websocket")) {
    throw new HandshakeError(400, "Bad Request");
  }
  if (!joined("connection").split(",").map((part) => part.trim()).includes("upgrade")) {
    throw new HandshakeError(400, "Bad Request");
  }
  if (values("sec-websocket-version").length !== 1 || values("sec-websocket-version")[0] !== "13") {
    throw new HandshakeError(426, "Upgrade Required", ["Sec-WebSocket-Version: 13"]);
  }

  const key = values("sec-websocket-key")[0];
  if (!/^[A-Za-z0-9+/]{22}==$/.test(key) || Buffer.from(key, "base64").length !== 16 ||
    Buffer.from(key, "base64").toString("base64") !== key) {
    throw new HandshakeError(400, "Bad Request");
  }

  const accept = createHash("sha1").update(key + GUID, "ascii").digest("base64");
  return [
    "HTTP/1.1 101 Switching Protocols",
    "Upgrade: websocket",
    "Connection: Upgrade",
    `Sec-WebSocket-Accept: ${accept}`,
    "",
    "",
  ].join("\r\n");
}
