# Challenge #002 — WebSocket Server (RFC 6455)

> Build a small WebSocket echo server directly on TCP, from the HTTP upgrade through masked frames and the close handshake.

| Field | Value |
|---|---|
| **Domain** | Networking |
| **Difficulty** | Advanced |
| **Language** | JavaScript (ESM, zero runtime dependencies) |
| **Date** | 2026-12-15 |
| **Core Principles** | HTTP upgrade, incremental byte parsing, masking, fragmentation, close state machine |

---

## Quick Mental Model

TCP delivers an ordered stream of bytes, not whole messages. The server first buffers enough bytes to validate an HTTP/1.1 upgrade, then treats the remaining stream as WebSocket frames. Each client frame is length-decoded and unmasked before its payload can become a text or binary message. The echo example sits above this protocol machinery and simply sends each complete message back.

## Recommended Reading Order

1. Read [`FIRST_PRINCIPLES.md`](FIRST_PRINCIPLES.md) for wire rules and state transitions.
2. Follow the implementation:
   - [`src/handshake.js`](src/handshake.js) — request validation and the RFC accept digest.
   - [`src/frame.js`](src/frame.js) — incremental frame parsing and server frame encoding.
   - [`src/connection.js`](src/connection.js) — fragmentation, control frames, UTF-8, and closure.
   - [`src/server.js`](src/server.js) — raw TCP listener, bounded HTTP header buffering, and upgrades.
   - [`src/index.js`](src/index.js) — exports and runnable echo server.
3. Read the unit and integration tests in [`tests/`](tests/).
4. Run [`demo/demo.js`](demo/demo.js) to see handshake, echo, ping/pong, fragmentation, and close.

## Run Locally

Requires **Node.js 18+**:

```bash
npm test
npm run demo
npm start
```

The echo server binds to `127.0.0.1:8080` by default. Set `PORT` to choose another port.

## Built From Scratch

- **Implemented from first principles:** HTTP upgrade parsing, the RFC 6455 accept value, frame lengths and masks, fragmented messages, control-frame handling, and close-state transitions.
- **Forbidden shortcuts avoided:** no `ws` or other WebSocket package; only Node built-ins (`node:net`, `node:crypto`, and `node:util`) are used.
