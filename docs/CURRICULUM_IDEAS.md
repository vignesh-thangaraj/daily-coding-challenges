# First-Principles Engineering Curriculum Ideas

When you message `openbot` without a specific topic (e.g., *"pick today's coding challenge"* or *"give me a storage challenge"*), `openbot` can pick an unbuilt topic from this catalog.

## Networking
- **WebSocket Server (RFC 6455)** — Raw TCP upgrade handshake, SHA-1 accept key, bit-level frame parsing, client masking, fragmentation, ping/pong, close handshake.
- **HTTP/1.1 Server From Raw TCP** — Incremental request parser, chunked transfer encoding, keep-alive connection pooling, static file streaming, range requests.
- **Layer-7 Reverse Proxy & Load Balancer** — Round-robin / least-connections / weighted routing, active health checks, circuit breaker, connection timeouts, `X-Forwarded-*` headers.
- **DNS Recursive/Forwarding Resolver (RFC 1035)** — Raw UDP packet encoding/decoding, DNS label pointer compression, TTL-aware cache, upstream forwarding.
- **TCP-Style Reliable Delivery Over UDP** — Sequence numbers, ACKs, sliding window, retransmission timer (RTT estimation), duplicate & out-of-order handling.
- **Forward HTTP/HTTPS CONNECT Tunnel Proxy** — Proxy parsing, `CONNECT` bidirectional TCP tunneling, ACL filtering, bandwidth & connection limits.
- **IRC / Multi-Room Pub-Sub Chat Server** — Line-framed TCP protocol, channel membership, presence, backpressure for slow consumers.

## Storage & Databases
- **Log-Structured Merge-Tree (LSM-Tree) KV Store** — Write-ahead log (WAL), in-memory MemTable, immutable SSTables, sparse index, Bloom filter, tiered compaction.
- **Append-Only Bitcask Key-Value Engine** — Crash-safe CRC32 log records, in-memory keydir hash index, log compaction & hint files, tombstone deletes.
- **B+ Tree On-Disk Page Engine** — Fixed-size 4KB pages, slotted page format, node splitting/merging, range scans, buffer pool with LRU eviction.
- **Mini Redis Server (RESP2 Protocol)** — RESP binary-safe wire parser/encoder, strings/lists/hashes/sets, passive + active TTL expiration, RDB/AOF persistence.
- **Full-Text Inverted Index & BM25 Search Engine** — Tokenization, stemming, postings lists, delta/varint encoding, boolean queries, TF-IDF / BM25 ranking.
- **Time-Series Storage Engine** — Append-only time partitions, delta-of-delta timestamp compression, Gorilla-style float encoding, downsampling rollups.

## Distributed Systems
- **Raft Consensus Core** — Leader election with randomized timeouts, log replication, term monotonicity, split-vote recovery, simulated flaky/partitioned network transport.
- **Consistent Hashing Ring With Virtual Nodes** — Hash ring placement, bounded load / virtual nodes, minimal key migration measurement on node add/remove.
- **Distributed Rate Limiter** — Token bucket, leaky bucket, fixed window, sliding window log & sliding window counter compared under burst traffic.
- **Gossip Membership Protocol (SWIM)** — Failure detection via ping / indirect ping-req, suspicion state machine, dissemination piggybacking.
- **Conflict-Free Replicated Data Types (CRDTs)** — G-Counter, PN-Counter, LWW-Element-Set, and OR-Set proving commutativity, associativity, and idempotency under network partitions.
- **Write-Ahead Job Queue & Retry Scheduler** — Durable queue, visibility timeouts, dead-letter queue, exponential backoff with jitter, idempotency keys.

## Compilers & Parsers
- **JSON Parser & Serializer From Scratch** — Hand-written lexer + recursive descent parser, UTF-16 surrogate pairs, strict RFC 8259 edge cases, precise line/column errors.
- **Regular Expression Engine (Thompson NFA)** — Shunting-yard regex AST, Thompson's construction to NFA, epsilon-closure simulation guaranteeing $O(nm)$ matching (no catastrophic backtracking!).
- **SQL Query Parser & Mini Execution Engine** — Tokenizer, Pratt expression parser, `SELECT`/`WHERE`/`ORDER BY`/`GROUP BY`/`JOIN`, Volcano iterator execution model.
- **Stack-Based Bytecode Virtual Machine** — Mini expression/function language compiler -> bytecode emitter -> stack VM with call frames, closures, and disassembly trace.
- **Markdown-to-HTML Parser** — Block vs inline two-phase parsing, nested lists/blockquotes, fenced code blocks, proper HTML escaping.
- **Diff Tool (Myers Diff Algorithm)** — Edit graph shortest-path search, minimal unified diff output, hunk generation.

## OS & Runtime
- **Mini Git Internals** — SHA-1 content-addressed object store (`blob`, `tree`, `commit`), zlib compression, index staging, branch refs, `init`/`hash-object`/`write-tree`/`commit-tree`/`log`.
- **Cooperative Event Loop & Promise/A+ Runtime** — Microtask vs macrotask queues, timers min-heap, full Promise/A+ state machine and chaining resolution procedure.
- **Memory Allocator Simulator** — Explicit free list over a single `ArrayBuffer`, block headers/footers, first-fit vs best-fit, splitting and boundary-tag coalescing.
- **Process / Task Scheduler Simulator** — Round-robin, Shortest Job First, Multi-Level Feedback Queue (MLFQ) comparing turnaround time, response time, and starvation.
- **Cron Expression Parser & Next-Tick Scheduler** — 5-field cron parsing, ranges/steps/lists, DST-safe next-execution calculation, priority queue runner.

## Cryptography & Security
- **JWT & HMAC-SHA256 Auth Primitives (RFC 7519)** — Base64url encoding, constant-time signature verification, algorithm confusion protection (`alg: none`), `exp`/`nbf`/`iss` validation.
- **TOTP Two-Factor Authenticator (RFC 6238 / RFC 4226)** — Base32 decoder, HMAC-SHA1 dynamic truncation, 30-second time-step windows, clock-skew tolerance.
- **Merkle Tree & Inclusion Proofs** — Binary hash tree construction, domain separation (leaf vs internal prefixes), $O(\log n)$ inclusion proof generation & verification.
- **Huffman Compression & Decompression Tool** — Frequency table, min-heap tree builder, canonical bit-level packing/unpacking, binary header framing.

## Developer Tooling
- **UNIX `wc`, `grep`, and `cut` Pipeline Tools** — Streaming chunked byte/UTF-8 character/line counting without loading huge files into RAM.
- **Dependency Graph & Incremental Build Runner** — Topological sort, cycle detection with path reporting, content-hash caching, parallel task execution.
- **Static Site / Template Engine** — Lexer + AST template compiler (`{{ var }}`, `{% if %}`, `{% for %}`), HTML auto-escaping, partials.
- **Structured Log Aggregator & Query Engine** — Streaming NDJSON ingestion, ring-buffer tailing, indexed field filters, percentile latency (`p50`/`p95`/`p99`) aggregation.
