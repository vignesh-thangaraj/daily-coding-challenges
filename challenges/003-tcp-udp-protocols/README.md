# Challenge #003 — TCP and UDP Echo Protocols

> Compare TCP's byte stream with UDP's message datagrams by building small echo services and explicit application framing.

| Field | Value |
|---|---|
| **Domain** | Networking |
| **Difficulty** | Intermediate |
| **Language** | JavaScript (ESM, zero runtime dependencies) |
| **Date** | 2026-12-17 |
| **Core Principles** | Stream framing, datagram boundaries, length fields, request IDs, payload limits |

---

## Quick Mental Model

TCP gives an application a reliable ordered byte stream, so the application must mark where each message ends. This project adds a four-byte length prefix and incrementally reconstructs complete messages. UDP preserves each send as a datagram, so it needs no stream reassembly, but it may lose or reorder datagrams. A small UDP packet format adds versioning and request IDs while keeping each packet within a conservative size cap.

The operating system provides the TCP and UDP transport stacks. This challenge builds application protocols on top of those sockets, making their different contracts visible.

## Recommended Reading Order

1. Read [`FIRST_PRINCIPLES.md`](FIRST_PRINCIPLES.md) for the two wire layouts and their constraints.
2. Walk through the code:
   - [`src/tcp-framing.js`](src/tcp-framing.js) — four-byte big-endian length framing.
   - [`src/tcp-echo.js`](src/tcp-echo.js) — stream server using Node's `net` sockets.
   - [`src/udp-packet.js`](src/udp-packet.js) — versioned application datagram encoding.
   - [`src/udp-echo.js`](src/udp-echo.js) — datagram server using Node's `dgram` sockets.
   - [`src/index.js`](src/index.js) — exports and runnable paired servers.
3. Compare [`tests/tcp-framing.test.js`](tests/tcp-framing.test.js), [`tests/tcp-echo.test.js`](tests/tcp-echo.test.js), [`tests/udp-packet.test.js`](tests/udp-packet.test.js), and [`tests/udp-echo.test.js`](tests/udp-echo.test.js).
4. Run [`demo/demo.js`](demo/demo.js) to see split TCP writes, coalesced messages, and a binary UDP request.

## Run Locally

Requires **Node.js 18+**:

```bash
npm test
npm run demo
npm start
```

The paired server listens on `127.0.0.1:9000` for TCP and `127.0.0.1:9001` for UDP by default. Set `TCP_PORT` or `UDP_PORT` to change them.

## Built From Scratch

- **Implemented from first principles:** TCP message framing and reassembly, a compact versioned UDP packet format, request ID handling, validation, and size limits.
- **Forbidden shortcuts avoided:** no networking framework or packet-format library; only Node's built-in `node:net` and `node:dgram` are used. The OS supplies the transport implementations.
