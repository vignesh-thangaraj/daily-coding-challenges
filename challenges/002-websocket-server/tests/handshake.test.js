import test from "node:test";
import assert from "node:assert/strict";
import { createHandshakeResponse, HandshakeError } from "../src/handshake.js";

const request = (overrides = {}) => {
  const headers = {
    Host: "server.example.com",
    Upgrade: "websocket",
    Connection: "keep-alive, Upgrade",
    "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==",
    "Sec-WebSocket-Version": "13",
    ...overrides,
  };
  return `GET /chat HTTP/1.1\r\n${Object.entries(headers).map(([k, v]) => `${k}: ${v}\r\n`).join("")}\r\n`;
};

test("matches the RFC 6455 sample accept digest", () => {
  const response = createHandshakeResponse(request());
  assert.match(response, /^HTTP\/1\.1 101 Switching Protocols/m);
  assert.match(response, /Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK\+xOo=/);
  assert.match(response, /Upgrade: websocket\r\nConnection: Upgrade/);
});

test("requires HTTP/1.1 upgrade headers and one canonical 16-byte nonce", () => {
  assert.throws(() => createHandshakeResponse("POST / HTTP/1.1\r\n\r\n"), HandshakeError);
  assert.throws(() => createHandshakeResponse(request({ Host: "" })), /Bad Request/);
  assert.throws(() => createHandshakeResponse(request({ Upgrade: "h2c" })), /Bad Request/);
  assert.throws(() => createHandshakeResponse(request({ Connection: "keep-alive" })), /Bad Request/);
  assert.throws(() => createHandshakeResponse(request({ "Sec-WebSocket-Key": "bad" })), /Bad Request/);
});

test("reports the required protocol version", () => {
  assert.throws(
    () => createHandshakeResponse(request({ "Sec-WebSocket-Version": "12" })),
    (error) => error instanceof HandshakeError && error.status === 426 && error.headers.includes("Sec-WebSocket-Version: 13"),
  );
});

test("rejects duplicated security-sensitive headers and folded lines", () => {
  const duplicate = request().replace("Sec-WebSocket-Version: 13\r\n", "Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n");
  assert.throws(() => createHandshakeResponse(duplicate), /Bad Request/);
  assert.throws(() => createHandshakeResponse(request().replace("Upgrade: websocket", " Upgrade: websocket")), /Bad Request/);
});
