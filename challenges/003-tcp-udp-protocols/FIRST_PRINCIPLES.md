# First Principles: TCP and UDP Echo Protocols

> TCP and UDP offer different transport contracts: one carries an ordered stream, the other carries independent datagrams.

## 1. Fundamental Problem & Constraints

Applications need to move information between processes, but the transport layer controls how those bytes arrive. TCP gives the application a connection-oriented, reliable, ordered stream. It does not preserve the boundaries between writes or application messages. If one side writes two messages, the receiver may read them as one chunk or many. A separate framing rule is necessary whenever the application needs message boundaries.

UDP exposes independent datagrams. A datagram keeps its boundary at the receiving socket, but delivery, ordering, and duplicate suppression are not guaranteed by UDP. An application that needs these properties must design them above UDP, including acknowledgements, timers, deduplication, and congestion behavior. This exercise deliberately does not claim reliability for its UDP echo service.

Node's `net` and `dgram` APIs use the operating system's transport stack. Building TCP's sequence numbers, congestion control, retransmissions, and UDP/IP headers requires lower-level networking access than these ordinary application socket APIs provide. This challenge therefore implements the application framing and packet formats above real TCP and UDP sockets, allowing a direct comparison without pretending to replace the operating system.

## 2. Core Invariants & Specification

### TCP application frame

```text
  4 bytes, unsigned big-endian       exactly N bytes
+----------------------------------+----------------------+
|              N                   | application payload |
+----------------------------------+----------------------+
```

The decoder buffers until it has all four length bytes and then all `N` payload bytes. It can emit several messages from one TCP read. The configured maximum is checked as soon as the length field is available.

### UDP teaching packet

```text
byte offset   0       2       3       4              8       10
              +-------+-------+-------+--------------+-------+-----------+
field         | magic | ver.  | type  | request ID   | size  | payload   |
width         | 2 B   | 1 B   | 1 B   | 4 B          | 2 B   | 0..1190 B |
              +-------+-------+-------+--------------+-------+-----------+
```

All integer fields are unsigned and big-endian. The magic is `0x5444` (`TD`), version is `1`, request type is `1`, and response type is `2`. Total encoded packet size is capped at 1200 bytes in this exercise.

| Invariant | Why It Must Hold | Where Enforced |
|---|---|---|
| TCP's four-byte prefix describes exactly one following payload. | Without a boundary rule, a receiver cannot distinguish adjacent application messages. | [`src/tcp-framing.js`](src/tcp-framing.js) → `encodeTcpMessage()`, `TcpMessageDecoder.push()` |
| TCP parsing waits for complete prefix and payload, and can return multiple messages. | TCP read chunk boundaries are unrelated to application messages. | [`src/tcp-framing.js`](src/tcp-framing.js) → `TcpMessageDecoder.push()` |
| An announced TCP length above the configured cap is rejected immediately. | A peer must not reserve unbounded memory by declaring a huge message. | [`src/tcp-framing.js`](src/tcp-framing.js) → `TcpMessageDecoder.push()` |
| UDP packets have one exact header, version, type, ID, and declared payload length. | Datagrams need self-contained metadata because there is no connection stream to supply context. | [`src/udp-packet.js`](src/udp-packet.js) → `encodeUdpPacket()`, `decodeUdpPacket()` |
| A decoded UDP packet length exactly matches its payload field. | Trailing or missing bytes can otherwise create ambiguous packet interpretation. | [`src/udp-packet.js`](src/udp-packet.js) → `decodeUdpPacket()` |
| UDP requests are echoed with the same request ID and as one response datagram. | The application can correlate replies even when multiple requests are outstanding. | [`src/udp-echo.js`](src/udp-echo.js) → `#receive()` |
| Malformed UDP datagrams are dropped without creating connection state. | UDP has no connection to close and no built-in handshake for rejecting one sender. | [`src/udp-echo.js`](src/udp-echo.js) → `#receive()` |

## 3. Architecture & Data Flow

```mermaid
flowchart LR
  TCPClient[TCP client bytes] --> T1[src/tcp-framing.js: decode stream]
  T1 --> T2[src/tcp-echo.js: net server]
  T2 --> T3[src/tcp-framing.js: encode reply]
  T3 --> TCPClient
  UDPClient[One UDP datagram] --> U1[src/udp-packet.js: validate packet]
  U1 --> U2[src/udp-echo.js: dgram server]
  U2 --> U3[src/udp-packet.js: encode response]
  U3 --> UDPClient
  T2 --> App[src/index.js: paired echo services]
  U2 --> App
```

The TCP decoder owns a partial byte buffer and emits complete payloads to `TcpEchoServer`; the server wraps each payload in a new prefix. The UDP socket receives one complete datagram at a time, validates the custom header and exact length, and replies to that sender with its request ID. `index.js` starts both independent services so they can be observed together.

## 4. Built-From-Scratch Boundaries & Trade-offs

- **Built directly from primitives:** TCP length-prefix encoding, incremental stream parsing, UDP application packet encoding, field validation, request correlation, and echo responses.
- **Standard library foundations used:** Node's `node:net` and `node:dgram` sockets plus `Buffer` for explicit byte layout.
- **Outside the scope:** the operating system implements TCP/IP transport headers, connection establishment, TCP reliability and congestion control, UDP checksums, IP routing, and fragmentation behavior.
- **Deliberate simplifications:** TCP uses a fixed four-byte length prefix and a configurable 1 MiB default limit. UDP uses a tiny echo request/response format with no retransmission, ordering, authentication, or congestion controller.
- **Packet size:** the 1200-byte limit is a conservative teaching choice to avoid common IP fragmentation cases; it is not a universal guarantee for every network path.
- **Trade-offs:** length-prefixing adds four bytes but handles arbitrary binary payloads. UDP's request ID aids correlation but does not itself make delivery reliable or unique across clients.

## 5. Code Walkthrough

1. **[`src/tcp-framing.js`](src/tcp-framing.js)** — `encodeTcpMessage()` writes the length prefix. `TcpMessageDecoder.push()` retains incomplete bytes and emits every complete frame in order.
2. **[`src/tcp-echo.js`](src/tcp-echo.js)** — `TcpEchoServer` creates a decoder per socket, echoes framed payloads, rejects oversized declarations, and destroys live sockets during shutdown.
3. **[`src/udp-packet.js`](src/udp-packet.js)** — `encodeUdpPacket()` and `decodeUdpPacket()` define and validate the 10-byte custom header and exact payload size.
4. **[`src/udp-echo.js`](src/udp-echo.js)** — `UdpEchoServer.#receive()` decodes one datagram, drops malformed or non-request packets, and replies with the same ID.
5. **[`src/index.js`](src/index.js)** — exports the public APIs and runs both services as a small local example.
6. **[`tests/tcp-framing.test.js`](tests/tcp-framing.test.js)** and **[`tests/tcp-echo.test.js`](tests/tcp-echo.test.js)** — verify split headers/payloads, multiple frames per read, empty messages, and oversized length rejection over a real TCP socket.
7. **[`tests/udp-packet.test.js`](tests/udp-packet.test.js)** and **[`tests/udp-echo.test.js`](tests/udp-echo.test.js)** — verify binary round trips, packet limits, malformed fields, request ID preservation, and dropping invalid datagrams.
8. **[`demo/demo.js`](demo/demo.js)** — contrasts split and coalesced stream writes with one self-contained UDP packet.

## 6. Edge Cases & Failure Modes

1. **TCP prefix split over reads:** the decoder waits until all four prefix bytes exist; tests feed the prefix byte groups separately.
2. **TCP payload split over reads:** the decoder holds the incomplete payload and emits it only when complete.
3. **Several TCP messages coalesced in one read:** the decoder loops and returns each frame in order.
4. **Oversized TCP declaration:** the server closes that client socket as soon as it sees a length above the cap, before buffering the claimed body.
5. **Binary and empty payloads:** framing is length-based, so it does not rely on terminators or text decoding.
6. **Malformed UDP magic, version, type, or length:** the parser rejects it, and the server drops it without replying.
7. **UDP maximum payload:** the packet encoder rejects bytes beyond the 1200-byte total datagram limit.
8. **UDP loss or reordering:** the demo's request ID permits reply correlation, but no retry or sequence protocol is included; clients must tolerate a missing reply.

## 7. Primary References & Further Exploration

- [RFC 9293: Transmission Control Protocol (TCP)](https://www.rfc-editor.org/rfc/rfc9293.html), the current consolidated TCP standard.
- [RFC 768: User Datagram Protocol (UDP)](https://datatracker.ietf.org/doc/rfc768/), the UDP specification.
- [RFC 8085: UDP Usage Guidelines](https://www.rfc-editor.org/rfc/rfc8085.html), application design guidance for UDP; it is updated by RFC 8899.
- Node.js references: [`net`](https://nodejs.org/api/net.html) and [`dgram`](https://nodejs.org/api/dgram.html).

Hands-on experiments:

1. Remove the TCP length prefix and send two payloads in one write. Observe why the receiver cannot infer where one ends and the next begins.
2. Send two UDP requests quickly with different IDs and deliberately delay one response; use the IDs to correlate replies without assuming arrival order.
3. Add sequence numbers, acknowledgements, retransmission timers, and duplicate suppression above UDP. Then document why congestion control and path-MTU handling are also needed before using such a protocol on a real network.
