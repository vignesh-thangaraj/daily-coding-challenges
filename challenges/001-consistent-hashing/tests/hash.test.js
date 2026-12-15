import test from "node:test";
import assert from "node:assert/strict";
import { hashToken } from "../src/hash.js";

test("hashes are stable, fixed-width, and separated by token kind", () => {
  const first = hashToken("key", "client-42");
  assert.equal(first, hashToken("key", "client-42"));
  assert.match(first, /^[0-9a-f]{64}$/);
  assert.notEqual(first, hashToken("node", "client-42"));
  assert.notEqual(hashToken("node", "cache", 1), hashToken("node", "cache", 2));
});

test("rejects invalid token inputs", () => {
  assert.throws(() => hashToken("other", "x"), /kind/);
  assert.throws(() => hashToken("key", 12), /string/);
  assert.throws(() => hashToken("node", "x", -1), /replica/);
});
