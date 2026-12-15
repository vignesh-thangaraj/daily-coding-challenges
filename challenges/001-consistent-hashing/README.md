# Challenge #001 — Consistent Hashing Ring

> Build a deterministic key-to-node ring that limits key movement when storage nodes join or leave.

| Field | Value |
|---|---|
| **Domain** | Data Structures & Algorithms |
| **Difficulty** | Intermediate |
| **Language** | JavaScript (ESM, zero runtime dependencies) |
| **Date** | 2026-12-15 |
| **Core Principles** | Hash-space ordering, virtual nodes, lower-bound search, minimal remapping |

---

## Quick Mental Model

Hash both keys and node replicas into the same circular 256-bit space. A key belongs to the first point at or clockwise from its own hash; if it passes the last point, it wraps to the beginning. Virtual nodes give each physical node many chances to occupy the ring, which improves balance. Adding a node inserts points into existing gaps, so only keys in those gaps change owners.

## Recommended Reading Order

1. Read [`FIRST_PRINCIPLES.md`](FIRST_PRINCIPLES.md) for the constraints and invariants.
2. Walk through the implementation:
   - [`src/hash.js`](src/hash.js) — domain-separated SHA-256 positions.
   - [`src/ring.js`](src/ring.js) — virtual-point management, routing, and distribution counts.
   - [`src/index.js`](src/index.js) — public exports and small command-line example.
3. Read [`tests/hash.test.js`](tests/hash.test.js) and [`tests/ring.test.js`](tests/ring.test.js) for boundary and remapping properties.
4. Run [`demo/demo.js`](demo/demo.js) to see distribution and node changes.

## Run Locally

Requires **Node.js 18+**:

```bash
npm test
npm run demo
npm start -- customer-42 customer-99
```

## Built From Scratch

- **Implemented from first principles:** ring point encoding, virtual-node placement, clockwise lower-bound lookup, wraparound, and movement measurement.
- **Forbidden shortcuts avoided:** no hashing or consistent-hashing package; SHA-256 comes from Node's built-in `node:crypto`.
