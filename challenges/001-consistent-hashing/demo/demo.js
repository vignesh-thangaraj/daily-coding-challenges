import { ConsistentHashRing } from "../src/ring.js";

const keys = Array.from({ length: 1000 }, (_, index) => `session-${index}`);
const ring = new ConsistentHashRing({ replicas: 128 });
for (const node of ["cache-a", "cache-b", "cache-c"]) ring.addNode(node);

console.log("1) Initial key counts across three cache nodes");
console.table(ring.getDistribution(keys));

const before = new Map(keys.map((key) => [key, ring.getNode(key)]));
ring.addNode("cache-d");
const moved = keys.filter((key) => ring.getNode(key) !== before.get(key));
console.log(`\n2) Add cache-d: ${moved.length}/${keys.length} keys move, and all land on cache-d`);
console.log(`   Moved correctly: ${moved.every((key) => ring.getNode(key) === "cache-d")}`);

ring.removeNode("cache-b");
console.log("\n3) Remove cache-b; sample routes after redistribution");
for (const key of keys.slice(0, 8)) console.log(`   ${key.padEnd(14)} → ${ring.getNode(key)}`);

console.log("\n4) Repeat lookups are deterministic");
console.log(`   customer-42 → ${ring.getNode("customer-42")} → ${ring.getNode("customer-42")}`);
