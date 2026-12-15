import { createHash } from "node:crypto";

const DOMAIN = "consistent-hash/v1";

function digest(kind, value, replica = 0) {
  const valueBytes = Buffer.from(value, "utf8");
  const length = Buffer.allocUnsafe(4);
  length.writeUInt32BE(valueBytes.length);
  const ordinal = Buffer.allocUnsafe(4);
  ordinal.writeUInt32BE(replica);

  return createHash("sha256")
    .update(DOMAIN, "utf8")
    .update("\0", "utf8")
    .update(kind, "utf8")
    .update("\0", "utf8")
    .update(length)
    .update(valueBytes)
    .update(ordinal)
    .digest("hex");
}

/** Hash a key or a virtual-node identity into the 256-bit ring space. */
export function hashToken(kind, value, replica = 0) {
  if (kind !== "key" && kind !== "node") {
    throw new TypeError('kind must be "key" or "node"');
  }
  if (typeof value !== "string") throw new TypeError("value must be a string");
  if (!Number.isInteger(replica) || replica < 0 || replica > 0xffffffff) {
    throw new RangeError("replica must be an unsigned 32-bit integer");
  }
  return digest(kind, value, replica);
}
