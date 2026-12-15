import test from "node:test";
import assert from "node:assert/strict";
import { ConsistentHashRing } from "../src/ring.js";

test("validates configuration and node identities", () => {
  assert.throws(() => new ConsistentHashRing({ replicas: 0 }), /replicas/);
  assert.throws(() => new ConsistentHashRing({ hash: 1 }), /hash/);
  const ring = new ConsistentHashRing({ replicas: 2 });
  assert.throws(() => ring.addNode(""), /non-empty/);
  assert.throws(() => ring.addNode(null), /non-empty/);
});

test("adds nodes once and routes to the first clockwise point with wraparound", () => {
  const ring = new ConsistentHashRing({ replicas: 3 });
  assert.equal(ring.getNode("key"), undefined);
  assert.equal(ring.addNode("a"), true);
  assert.equal(ring.addNode("a"), false);
  assert.equal(ring.size, 1);
  assert.equal(ring.virtualNodeCount, 3);
  for (const key of ["alpha", "β", "key-99"]) assert.equal(ring.getNode(key), "a");
  assert.throws(() => ring.getNode(""), /non-empty/);
  assert.throws(() => ring.getNode(undefined), /non-empty/);
});

test("removing a node clears its points and only absent nodes return false", () => {
  const ring = new ConsistentHashRing({ replicas: 40 });
  ring.addNode("a");
  ring.addNode("b");
  assert.equal(ring.removeNode("missing"), false);
  assert.equal(ring.removeNode("a"), true);
  assert.equal(ring.removeNode("a"), false);
  assert.equal(ring.size, 1);
  assert.equal(ring.virtualNodeCount, 40);
  for (let i = 0; i < 100; i += 1) assert.equal(ring.getNode(`key-${i}`), "b");
  assert.equal(ring.removeNode("b"), true);
  assert.equal(ring.getNode("key"), undefined);
});

test("adding a node moves only the keys whose clockwise owner becomes that node", () => {
  const ring = new ConsistentHashRing({ replicas: 128 });
  for (const node of ["a", "b", "c", "d", "e", "f"]) ring.addNode(node);
  const keys = Array.from({ length: 5000 }, (_, index) => `customer-${index}`);
  const before = new Map(keys.map((key) => [key, ring.getNode(key)]));
  ring.addNode("g");
  let moved = 0;
  for (const key of keys) {
    const after = ring.getNode(key);
    if (after !== before.get(key)) {
      moved += 1;
      assert.equal(after, "g");
    }
  }
  assert.ok(moved > 0 && moved < keys.length / 3, `unexpected movement: ${moved}`);
});

test("distribution reports every node and rejects non-array input", () => {
  const ring = new ConsistentHashRing({ replicas: 64 });
  ring.addNode("a");
  ring.addNode("b");
  const counts = ring.getDistribution(Array.from({ length: 300 }, (_, i) => `key-${i}`));
  assert.deepEqual(Object.keys(counts), ["a", "b"]);
  assert.equal(counts.a + counts.b, 300);
  assert.throws(() => ring.getDistribution("keys"), /array/);
});

test("invalid custom hash output leaves an added node out of the ring", () => {
  let calls = 0;
  const ring = new ConsistentHashRing({ replicas: 2, hash: () => (++calls === 2 ? "bad" : "0".repeat(64)) });
  assert.throws(() => ring.addNode("a"), /hexadecimal/);
  assert.equal(ring.size, 0);
  assert.equal(ring.virtualNodeCount, 0);
});
