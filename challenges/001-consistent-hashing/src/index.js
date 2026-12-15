export { hashToken } from "./hash.js";
export { ConsistentHashRing } from "./ring.js";

import { pathToFileURL } from "node:url";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { ConsistentHashRing } = await import("./ring.js");
  const ring = new ConsistentHashRing({ replicas: 64 });
  for (const node of ["cache-a", "cache-b", "cache-c"]) ring.addNode(node);
  for (const key of process.argv.slice(2)) console.log(`${key}\t${ring.getNode(key)}`);
  if (process.argv.length <= 2) console.log("Usage: npm start -- <key> [key ...]");
}
