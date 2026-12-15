# First Principles: Consistent Hashing Ring

> Start from changing membership: a useful distributed key map should avoid relocating every key whenever one machine is added or removed.

## 1. Fundamental Problem & Constraints

A direct map such as `hash(key) % nodeCount` is compact, but the divisor changes when the node count changes. For `n` evenly distributed nodes, adding one node changes the remainder mapping for roughly `n/(n+1)` of keys. Moving those keys may mean network transfers, cache misses, and load spikes.

Consistent hashing replaces the changing divisor with a stable circular coordinate space. Each key and each node replica receives a fixed hash position. A key is owned by the next node point clockwise from its position. Adding one machine places new points into the circle's existing gaps; only keys in those gaps acquire the new owner.

This implementation uses SHA-256 as a deterministic 256-bit coordinate source. A ring can be tested in one process, but a real cluster still needs every participant to agree on node identities, replica count, hash encoding, and membership version. The expected low-remapping property is probabilistic, not an absolute guarantee for every finite key set.

## 2. Core Invariants & Specification

The circular space is represented by 64 hexadecimal digits, so ordinary lexicographic order matches numeric order for the fixed-width lowercase representation.

```text
0x0000...0000 ---------------------------------- 0xffff...ffff
     node-a#0 ---- node-b#2 ---- node-a#1 ---- node-c#0
          key K ---------------------> first point clockwise
```

Each digest is domain-separated and length-prefixed:

```text
SHA-256(
  UTF8("consistent-hash/v1\0" + kind + "\0")
  || uint32_be(UTF8(value).byteLength)
  || UTF8(value)
  || uint32_be(replica)
)
kind = "key" or "node"
```

| Invariant | Why It Must Hold | Where Enforced |
|---|---|---|
| Keys and node replicas share the same fixed-width 256-bit coordinate space. | Comparing positions and walking clockwise must use one ordered space. | [`src/hash.js`](src/hash.js) → `hashToken()` |
| Key and node identities use different hash domains. | The same bytes used as a key and node must not alias by construction. | [`src/hash.js`](src/hash.js) → `digest()` |
| A node contributes exactly the configured number of virtual points. | Replicas spread each physical node across the circle and keep capacity proportional to point count. | [`src/ring.js`](src/ring.js) → `addNode()` |
| The ring is sorted by position with deterministic tie-breaking. | Binary search needs sorted input; hash collisions must not introduce unstable ordering. | [`src/ring.js`](src/ring.js) → `comparePoints()`, `addNode()` |
| A key maps to the first point with position `>=` its hash, wrapping to point zero. | This defines one owner for every key whenever the ring is nonempty. | [`src/ring.js`](src/ring.js) → `getNode()` |
| Membership mutation is atomic with respect to invalid hash output. | A malformed custom hash must not leave half a node installed. | [`src/ring.js`](src/ring.js) → `addNode()` |

Lookup is a lower-bound search:

```text
low = 0, high = pointCount
while low < high:
  mid = floor((low + high) / 2)
  if points[mid].position < keyPosition: low = mid + 1
  else: high = mid
owner = points[low % pointCount]
```

The modulo here handles only the wraparound case after binary search; it does not change the ring coordinates when a node is added.

## 3. Architecture & Data Flow

```mermaid
flowchart LR
  K[Key string] --> H[src/hash.js: hashToken]
  H --> P[Key position]
  N[Node identity + replica number] --> H
  H --> V[Virtual node points]
  V --> S[src/ring.js: sorted ring]
  P --> B[Binary lower-bound search]
  S --> B
  B --> O[Owning physical node]
  O --> I[src/index.js: public API and CLI]
```

`ConsistentHashRing.addNode()` hashes all of a node's replicas before installing them, then sorts the combined point list. `getNode()` hashes one key and searches the point list. `getDistribution()` repeats lookup for a supplied sample so the demo can display how balanced the chosen ring is. No network calls or external state are hidden behind these operations.

## 4. Built-From-Scratch Boundaries & Trade-offs

- **Built directly from low-level primitives:** digest input framing, virtual-node identities, ring point ordering, lower-bound routing, wraparound, and key movement checks.
- **Standard library foundations used:** Node's `node:crypto` SHA-256 implementation and `Buffer` for explicit byte lengths and unsigned big-endian integers.
- **Deliberate simplifications:** membership lives in one process; there is no gossip, replication, persistence, network transfer, weighted capacity, or live membership protocol.
- **Trade-offs:** rebuilding and sorting the point list makes mutation simple to inspect but costs `O(P log P)` per added node, where `P` is the total number of virtual points. A lookup costs `O(log P)`. Memory is `O(P)`. A production ring could insert points incrementally and use versioned membership snapshots.
- **Virtual-node trade-off:** more replicas usually smooth ownership across nodes, but use more memory and hash work. Real capacity differences require weighted replica counts, omitted here to keep the invariant clear.
- **Hash choice:** SHA-256 is available everywhere in Node and gives a wide, stable space. Consistent hashing does not require cryptographic security; a faster, stable hash may suit very high-throughput systems if every participant uses the same algorithm and encoding.

## 5. Code Walkthrough

1. **[`src/hash.js`](src/hash.js)** — `digest()` frames the version, kind, UTF-8 byte length, value, and replica ordinal. `hashToken()` validates the public inputs and returns a fixed-width lowercase digest.
2. **[`src/ring.js`](src/ring.js)** — `ConsistentHashRing` owns node membership and sorted points. `addNode()` builds points before mutation; `removeNode()` removes all points for one node; `getNode()` uses lower-bound search and wraparound; `getDistribution()` summarizes sample keys.
3. **[`src/index.js`](src/index.js)** — Exports the two public primitives and demonstrates route lookup when run directly.
4. **[`tests/hash.test.js`](tests/hash.test.js)** — Proves stable width, domain separation, and invalid-input rejection.
5. **[`tests/ring.test.js`](tests/ring.test.js)** — Covers empty and one-node rings, duplicate membership, wraparound, removal, valid custom-hash failure atomicity, distribution totals, and bounded movement when adding a node.
6. **[`demo/demo.js`](demo/demo.js)** — Measures a deterministic sample before and after membership changes and shows representative routes.

## 6. Edge Cases & Failure Modes

1. **Empty ring:** `getNode()` returns `undefined`, since there is no owner; the removal test proves this after the last node leaves.
2. **Wraparound:** a key beyond the last point returns to the first point; single-node routing exercises the wrap path regardless of key position.
3. **Duplicate node add or missing removal:** both are harmless no-ops that return `false`, avoiding duplicate virtual points or false membership changes.
4. **Malformed custom hash output:** `addNode()` validates all generated points before changing state; the test confirms the ring remains empty when replica generation fails.
5. **Hash collisions:** points are ordered by position, then stable string order and replica ordinal. This keeps traversal deterministic, though a collision can still make multiple points share a coordinate.
6. **Adding a node:** only keys whose new clockwise owner is the joining node should move. The test checks this property over 5,000 fixed sample keys and bounds the moved fraction for the selected six-node setup.
7. **Invalid identity/configuration:** empty node/key names and nonpositive replica counts throw early instead of creating ambiguous positions.

## 7. Primary References & Further Exploration

- Karger, Lehman, Leighton, Levine, Lewin, and Panigrahy, [“Consistent Hashing and Random Trees”](https://people.csail.mit.edu/karger/Papers/web.pdf), the original consistent-hashing work.
- DeCandia et al., [“Dynamo: Amazon’s Highly Available Key-value Store”](https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf), describing a production distributed key-value design that uses consistent hashing.
- Node.js documentation for [the `node:crypto` hash API](https://nodejs.org/api/crypto.html#class-hash) and [`Buffer`](https://nodejs.org/api/buffer.html).

Hands-on experiments:

1. Set `replicas` to `1`, then `128`, and compare the `npm run demo` distribution. Explain why a finite sample need not become perfectly even.
2. Temporarily replace clockwise lower-bound routing in `src/ring.js` with `hash(key) % nodes.length`; add one node and compare how many keys move.
3. Add a second hash implementation behind the existing `hash` option and verify that two independently created rings route the same keys identically only when their hash framing and membership match.
