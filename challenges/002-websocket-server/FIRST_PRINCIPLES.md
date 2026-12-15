# First Principles: WebSocket Server (RFC 6455)

> A WebSocket connection is a TCP byte stream with an HTTP upgrade followed by a framed, stateful protocol.

## 1. Fundamental Problem & Constraints

TCP guarantees ordered bytes, but it does not preserve the boundaries of writes or application messages. A single WebSocket frame may arrive in several TCP chunks, and several frames may arrive in one chunk. A correct implementation therefore needs a buffer that can say “not enough bytes yet,” consume exactly one complete frame, and leave later bytes untouched.

The connection begins as HTTP. A client asks to change protocols with an HTTP/1.1 `GET`; a server validates the request and answers with status 101. Only after that response does the WebSocket framing layer take over. The server proves it understood the client's nonce with the `Sec-WebSocket-Accept` digest. This is a protocol handshake, not authentication or encryption.

After the upgrade, clients mask every frame payload while servers send unmasked frames. Lengths can occupy 7, 16, or 64 bits. Messages may span multiple data frames, while ping, pong, and close control frames can appear between those fragments. These requirements make an echo server a useful exercise in parsing, explicit state, bounded memory, and graceful shutdown.

This challenge uses raw `node:net` TCP sockets to make those constraints visible. It handles text and binary messages, fragmentation, ping/pong, close frames, and protocol errors. It deliberately omits TLS, extensions, subprotocol negotiation, authentication, and a general HTTP server.

## 2. Core Invariants & Specification

The HTTP server key is a base64 encoding of 16 random bytes. The response value is:

```text
Sec-WebSocket-Accept = Base64(SHA-1(Sec-WebSocket-Key + GUID))
GUID = 258EAFA5-E914-47DA-95CA-C5AB0DC85B11
```

WebSocket frame layout, with network byte order for extended lengths:

```text
 0                   1                   2                   3
 0 1 2 3 4 5 6 7     0 1 2 3 4 5 6 7     ...
+-+-+-+-+-------+   +-+-+-+-+-+-+-+-+
|F|R|R|R| opcode|   |M|  payload len |   [extended length] [mask key] [payload]
|I|S|S|S|       |   |A|   (7 bits)   |
|N|V|V|V|       |   |S|               |
+-+-+-+-+-------+   +-+-+-+-+-+-+-+-+
```

When the 7-bit length is `126`, the next 16 bits contain the length; `127` selects the next 64 bits. The mask flag adds a 4-byte key before the payload. For a masked byte at index `i`, the original value is `wire[i] XOR mask[i mod 4]`.

| Invariant | Why It Must Hold | Where Enforced |
|---|---|---|
| The request is a valid HTTP/1.1 WebSocket upgrade with one 16-byte nonce and version 13. | The accept digest alone does not validate an upgrade request. | [`src/handshake.js`](src/handshake.js) → `createHandshakeResponse()` |
| The accept value hashes the original key plus the RFC GUID using SHA-1, then base64 encodes it. | Client and server must calculate the same handshake proof. | [`src/handshake.js`](src/handshake.js) → `createHandshakeResponse()` |
| Client frames are masked; server frames are not. | RFC 6455 assigns masking to client-to-server frames to avoid intermediary confusion. | [`src/frame.js`](src/frame.js) → `parseFrame()`, `encodeFrame()` |
| Reserved bits are zero and opcodes are recognized. | No negotiated extension exists here to define other bits or operations. | [`src/frame.js`](src/frame.js) → `parseFrame()` |
| A parser consumes only one whole frame and keeps partial bytes for later. | TCP chunk boundaries have no protocol meaning. | [`src/frame.js`](src/frame.js) → `parseFrame()`; [`src/connection.js`](src/connection.js) → `#receiveBytes()` |
| Control frames are final and at most 125 bytes. | Control traffic must stay small and cannot be fragmented. | [`src/frame.js`](src/frame.js) → `parseFrame()`, `encodeFrame()` |
| A continuation belongs to one active fragmented message; control frames may interleave. | Message assembly needs an unambiguous start and end without blocking ping/pong. | [`src/connection.js`](src/connection.js) → `#handleFrame()` |
| Text payloads and close reasons are valid UTF-8; configured payload limits are respected. | Bad encodings and unbounded lengths must not become application messages or consume arbitrary memory. | [`src/connection.js`](src/connection.js) → `#deliverMessage()`, `#appendFragment()`; [`src/frame.js`](src/frame.js) → `parseFrame()` |
| A close frame is answered once, and a timeout eventually releases a peer that never finishes closure. | Both sides need a graceful protocol ending without allowing shutdown to hang forever. | [`src/connection.js`](src/connection.js) → `close()`, `#receiveClose()`, `#armCloseTimeout()` |

## 3. Architecture & Data Flow

```mermaid
flowchart LR
  TCP[Raw TCP bytes] --> S[src/server.js: bounded HTTP header buffer]
  S --> H[src/handshake.js: validate and reply 101]
  S --> C[src/connection.js: per-socket state]
  C --> F[src/frame.js: parse client frame]
  F --> C
  C --> M[Complete text or binary message]
  M --> APP[src/index.js: echo application]
  APP --> C
  C --> F2[src/frame.js: encode unmasked server frame]
  F2 --> TCP
```

`server.js` retains bytes until it sees `CRLF CRLF`, with a fixed header cap. It passes any bytes after that delimiter to the WebSocket connection because the client may already have sent a frame. `connection.js` buffers the stream, repeatedly asks `frame.js` for one complete frame, and updates message or close state. `index.js` is only an example application; it echoes complete messages through the public `send()` method.

## 4. Built-From-Scratch Boundaries & Trade-offs

- **Built directly from low-level primitives:** HTTP upgrade validation, the accept digest input, frame length encoding/decoding, client-mask XOR, fragmentation state, ping/pong response, and close handshake.
- **Standard library foundations used:** `node:net` for TCP sockets, `node:crypto` for SHA-1, and `node:util` `TextDecoder` for fatal UTF-8 validation.
- **Deliberate simplifications:** one HTTP route shape is accepted; no subprotocol or extension is negotiated; there is no TLS, origin policy, authentication, compression, heartbeat scheduler, or production logging layer.
- **Limits:** default frame and message caps are 1 MiB; the HTTP header cap is 16 KiB. These are configurable on the server. A real service should also set connection limits and timeouts for incomplete handshakes.
- **Complexity:** frame parsing is linear in payload bytes because masking touches every byte. Message assembly stores each fragment then joins once. Buffering copies TCP chunks while accumulating; a high-throughput server could use a segmented queue to reduce copies.
- **Backpressure:** `socket.write()` delegates queueing to Node's stream implementation. This educational server does not add an application-level send queue or slow-client policy.

## 5. Code Walkthrough

1. **[`src/handshake.js`](src/handshake.js)** — `createHandshakeResponse()` parses the request line and headers, checks the upgrade prerequisites, and computes the RFC accept digest. `HandshakeError` carries the HTTP status for a rejected request.
2. **[`src/frame.js`](src/frame.js)** — `parseFrame()` returns one decoded frame or `null` when the buffer is incomplete. `encodeFrame()` builds unmasked server frames with the shortest valid length form. `ProtocolError` maps malformed input to a WebSocket close code.
3. **[`src/connection.js`](src/connection.js)** — `WebSocketConnection` buffers TCP data, assembles fragments, validates text, answers pings, emits messages, and manages `OPEN`, `CLOSING`, and `CLOSED` behavior.
4. **[`src/server.js`](src/server.js)** — `WebSocketServer` owns the TCP listener, caps the HTTP header, preserves post-header bytes, tracks connections, and closes them during server shutdown.
5. **[`src/index.js`](src/index.js)** — exports the protocol components and starts a small text/binary echo server when run as a program.
6. **[`tests/handshake.test.js`](tests/handshake.test.js)** and **[`tests/frame.test.js`](tests/frame.test.js)** — check the RFC example digest, strict headers, all length widths, incomplete prefixes, masking, and malformed frames.
7. **[`tests/server.test.js`](tests/server.test.js)** — performs raw TCP upgrades and exercises early frame bytes, text/binary echo, chunk boundaries, fragmentation, interleaved ping, invalid upgrade, size limits, UTF-8 errors, and shutdown.
8. **[`demo/demo.js`](demo/demo.js)** — uses a tiny raw TCP client to show five protocol operations without a WebSocket package.

## 6. Edge Cases & Failure Modes

1. **Split HTTP header:** TCP may divide `CRLF CRLF` across packets. `server.js` retains bytes until the delimiter appears and rejects headers beyond the configured cap.
2. **Frame bytes arrive with the upgrade request:** the server splits at the header terminator, completes the handshake, then queues the leftover bytes for the connection after the application can attach listeners.
3. **Partial or coalesced frames:** `parseFrame()` returns `null` for incomplete data and reports `bytesConsumed` for exactly one frame. Tests check every incomplete prefix and two frames in one buffer.
4. **Missing client mask or reserved bits:** the parser raises close code 1002 before delivering data; the integration test observes the unmasked-frame close.
5. **Large or unrepresentable lengths:** the parser checks configured caps before copying the payload and rejects oversized data with 1009.
6. **Fragmentation with an interleaved ping:** data fragments accumulate under one original opcode; ping is answered immediately and does not interrupt assembly.
7. **Invalid UTF-8:** text and close reasons use a fatal decoder. Invalid text closes with 1007 rather than silently replacing bad bytes.
8. **Peer does not answer a close:** a short timer destroys the socket so `WebSocketServer.close()` can finish instead of waiting indefinitely.

## 7. Primary References & Further Exploration

- Fette and Melnikov, [RFC 6455: The WebSocket Protocol](https://www.rfc-editor.org/rfc/rfc6455), especially sections 4 (opening handshake), 5 (framing), and 7 (closing).
- Node.js documentation for [`node:net`](https://nodejs.org/api/net.html), [`node:crypto`](https://nodejs.org/api/crypto.html), and [`TextDecoder`](https://nodejs.org/api/util.html#class-utiltextdecoder).

Hands-on experiments:

1. Change `maskPolicy` or remove the XOR step in `src/frame.js`; observe which client-frame tests fail and why masking is directional.
2. Lower `maxMessagePayload`, then send a fragmented message whose individual frames fit but whose combined size does not. Verify the 1009 close response.
3. Add a subprotocol negotiation path. Select only a protocol offered by the client and include it in the 101 response; test missing and unsupported offers.
