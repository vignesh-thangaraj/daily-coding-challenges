import { hashToken } from "./hash.js";

const HASH_PATTERN = /^[0-9a-f]{64}$/i;

function requireName(value, label) {
  if (typeof value !== "string" || value.length === 0) {
    throw new TypeError(`${label} must be a non-empty string`);
  }
}

function comparePoints(a, b) {
  const byPosition = a.position < b.position ? -1 : a.position > b.position ? 1 : 0;
  const byNode = a.node < b.node ? -1 : a.node > b.node ? 1 : 0;
  return byPosition || byNode || a.replica - b.replica;
}

/** A deterministic consistent-hash ring with a configurable number of virtual nodes. */
export class ConsistentHashRing {
  #replicas;
  #hash;
  #nodes = new Set();
  #points = [];

  constructor({ replicas = 100, hash = hashToken } = {}) {
    if (!Number.isInteger(replicas) || replicas < 1 || replicas > 0xffffffff) {
      throw new RangeError("replicas must be a positive unsigned 32-bit integer");
    }
    if (typeof hash !== "function") throw new TypeError("hash must be a function");
    this.#replicas = replicas;
    this.#hash = hash;
  }

  get size() {
    return this.#nodes.size;
  }

  get virtualNodeCount() {
    return this.#points.length;
  }

  get nodes() {
    return [...this.#nodes].sort();
  }

  addNode(node) {
    requireName(node, "node");
    if (this.#nodes.has(node)) return false;

    const points = [];
    for (let replica = 0; replica < this.#replicas; replica += 1) {
      const position = this.#hash("node", node, replica);
      if (typeof position !== "string" || !HASH_PATTERN.test(position)) {
        throw new TypeError("hash must return a 64-character hexadecimal string");
      }
      points.push({ position: position.toLowerCase(), node, replica });
    }

    // Validate the whole node before changing state, so a bad injected hash cannot leave a partial ring.
    this.#nodes.add(node);
    this.#points = [...this.#points, ...points].sort(comparePoints);
    return true;
  }

  removeNode(node) {
    requireName(node, "node");
    if (!this.#nodes.delete(node)) return false;
    this.#points = this.#points.filter((point) => point.node !== node);
    return true;
  }

  getNode(key) {
    requireName(key, "key");
    if (this.#points.length === 0) return undefined;

    const position = this.#hash("key", key);
    if (typeof position !== "string" || !HASH_PATTERN.test(position)) {
      throw new TypeError("hash must return a 64-character hexadecimal string");
    }
    const target = position.toLowerCase();

    // Lower-bound search finds the first clockwise point; wrap to zero at the ring's end.
    let low = 0;
    let high = this.#points.length;
    while (low < high) {
      const middle = low + Math.floor((high - low) / 2);
      if (this.#points[middle].position < target) low = middle + 1;
      else high = middle;
    }
    return this.#points[low % this.#points.length].node;
  }

  getDistribution(keys) {
    if (!Array.isArray(keys)) throw new TypeError("keys must be an array");
    const counts = Object.fromEntries(this.nodes.map((node) => [node, 0]));
    for (const key of keys) {
      const node = this.getNode(key);
      if (node !== undefined) counts[node] += 1;
    }
    return counts;
  }
}
