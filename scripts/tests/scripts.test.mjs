import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, it } from "node:test";
import { parseGithubRepoUrl, runCommand, slugify } from "../lib/utils.mjs";
import { allocateNextChallenge } from "../next-challenge.mjs";
import { publishChallenge } from "../publish-challenge.mjs";
import { updateIndex } from "../update-index.mjs";
import { validateChallenge } from "../validate-challenge.mjs";

const tempDirs = [];

function createTempRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dcc-test-repo-"));
  tempDirs.push(dir);

  fs.mkdirSync(path.join(dir, "challenges"), { recursive: true });
  fs.mkdirSync(path.join(dir, "templates"), { recursive: true });

  fs.writeFileSync(
    path.join(dir, "README.md"),
    [
      "# Daily Coding Challenges",
      "",
      "<!-- CHALLENGE_STATS_START -->",
      "**Total Challenges:** 0",
      "<!-- CHALLENGE_STATS_END -->",
      "",
      "<!-- CHALLENGE_INDEX_START -->",
      "| # | Date | Challenge | Domain | Difficulty | Lang | Core Principles |",
      "|---|---|---|---|---|---|---|",
      "<!-- CHALLENGE_INDEX_END -->",
      "",
    ].join("\n"),
    "utf8",
  );

  return dir;
}

function populateValidChallenge(challengeDir, overrides = {}) {
  const folder = path.basename(challengeDir);
  const number = overrides.number ?? 1;
  const slug = overrides.slug ?? folder.replace(/^\d{3}-/, "");

  fs.mkdirSync(path.join(challengeDir, "src"), { recursive: true });
  fs.mkdirSync(path.join(challengeDir, "tests"), { recursive: true });
  fs.mkdirSync(path.join(challengeDir, "demo"), { recursive: true });

  const pkg = {
    name: `challenge-${folder}`,
    version: "1.0.0",
    private: true,
    type: "module",
    scripts: {
      test: "node --test tests/*.test.js",
      demo: "node demo/demo.js",
      start: "node src/index.js",
    },
    ...(overrides.pkg ?? {}),
  };
  fs.writeFileSync(path.join(challengeDir, "package.json"), JSON.stringify(pkg, null, 2), "utf8");

  const meta = {
    number,
    slug,
    folder,
    date: "2026-12-15",
    title: "Ring Buffer Queue",
    domain: "Data Structures & Algorithms",
    difficulty: "Foundational",
    language: "JavaScript",
    summary: "Fixed-capacity circular ring buffer implemented directly on a pre-allocated array.",
    corePrinciples: ["O(1) modular indexing", "Bounded backpressure", "Zero-allocation reuse"],
    fromScratchPrimitives: ["Circular head/tail pointer arithmetic", "Overflow/underflow guards"],
    forbiddenShortcuts: ["denque", "tinyqueue"],
    entryPoints: {
      test: "npm test",
      demo: "npm run demo",
      start: "npm start",
    },
    ...(overrides.meta ?? {}),
  };
  fs.writeFileSync(
    path.join(challengeDir, "CHALLENGE_META.json"),
    JSON.stringify(meta, null, 2),
    "utf8",
  );

  fs.writeFileSync(
    path.join(challengeDir, "src", "ring-buffer.js"),
    `export class RingBuffer {
  constructor(capacity) {
    if (!Number.isInteger(capacity) || capacity <= 0) {
      throw new RangeError("capacity must be a positive integer");
    }
    this.capacity = capacity;
    this.slots = new Array(capacity);
    this.head = 0;
    this.tail = 0;
    this.size = 0;
  }

  enqueue(value) {
    if (this.size === this.capacity) {
      throw new Error("RingBuffer overflow");
    }
    this.slots[this.tail] = value;
    this.tail = (this.tail + 1) % this.capacity;
    this.size += 1;
  }

  dequeue() {
    if (this.size === 0) {
      return undefined;
    }
    const value = this.slots[this.head];
    this.slots[this.head] = undefined;
    this.head = (this.head + 1) % this.capacity;
    this.size -= 1;
    return value;
  }
}
`,
    "utf8",
  );

  fs.writeFileSync(
    path.join(challengeDir, "src", "index.js"),
    `export { RingBuffer } from "./ring-buffer.js";\n`,
    "utf8",
  );

  fs.writeFileSync(
    path.join(challengeDir, "tests", "ring-buffer.test.js"),
    overrides.testCode ??
      `import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { RingBuffer } from "../src/ring-buffer.js";

describe("RingBuffer", () => {
  it("preserves FIFO order across wrap-around boundaries", () => {
    const rb = new RingBuffer(3);
    rb.enqueue("a");
    rb.enqueue("b");
    assert.equal(rb.dequeue(), "a");
    rb.enqueue("c");
    rb.enqueue("d");
    assert.throws(() => rb.enqueue("e"), /overflow/);
    assert.equal(rb.dequeue(), "b");
    assert.equal(rb.dequeue(), "c");
    assert.equal(rb.dequeue(), "d");
    assert.equal(rb.dequeue(), undefined);
  });
});
`,
    "utf8",
  );

  fs.writeFileSync(
    path.join(challengeDir, "demo", "demo.js"),
    `import { RingBuffer } from "../src/ring-buffer.js";
const rb = new RingBuffer(2);
rb.enqueue(10);
rb.enqueue(20);
console.log("dequeued:", rb.dequeue(), rb.dequeue());
`,
    "utf8",
  );

  fs.writeFileSync(
    path.join(challengeDir, "README.md"),
    `# Challenge #001 — Ring Buffer Queue

A bounded circular FIFO queue implemented directly on a fixed array without shifting elements on dequeue.

## Quick Mental Model

Instead of calling \`Array.prototype.shift()\` (which is O(n)), maintain \`head\`, \`tail\`, and \`size\` counters that wrap modulo \`capacity\`.

## Recommended Reading Order

1. Read [FIRST_PRINCIPLES.md](FIRST_PRINCIPLES.md)
2. Inspect [src/ring-buffer.js](src/ring-buffer.js) and [tests/ring-buffer.test.js](tests/ring-buffer.test.js)
3. Run \`npm test\` and \`npm run demo\`
`,
    "utf8",
  );

  fs.writeFileSync(
    path.join(challengeDir, "FIRST_PRINCIPLES.md"),
    overrides.firstPrinciples ??
      `# First Principles: Ring Buffer Queue

## 1. Fundamental Problem & Constraints

Naive array queues suffer from O(n) element shifting on every dequeue or unbounded memory growth when consumers fall behind producers. In systems programming, network I/O, and audio pipelines, queues must deliver deterministic O(1) latency and strictly bounded memory allocation so backpressure is explicit rather than triggering out-of-memory crashes.

## 2. Core Invariants & Specification

| Invariant | Why It Must Hold | Where Enforced |
|---|---|---|
| \`0 <= size <= capacity\` | Prevents silent overwrites or negative length | \`src/ring-buffer.js\` -> \`enqueue()\` / \`dequeue()\` |
| \`tail === (head + size) % capacity\` | Keeps logical FIFO order consistent across wrap-around | \`src/ring-buffer.js\` |
| Cleared slots release references | Prevents retaining garbage-collectible objects after dequeue | \`src/ring-buffer.js\` -> \`dequeue()\` |

## 3. Architecture & Data Flow

\`\`\`mermaid
flowchart LR
  Producer["Producer"] -->|enqueue| Tail["tail = (tail + 1) % capacity"]
  Tail --> Slots["Fixed Array Slots"]
  Slots -->|dequeue| Head["head = (head + 1) % capacity"]
  Head --> Consumer["Consumer"]
\`\`\`

## 4. Built-From-Scratch Boundaries & Trade-offs

We implement modular pointer indexing directly on a pre-allocated JS array rather than importing queue packages. Using an explicit \`size\` counter distinguishes full vs empty without sacrificing one slot of capacity. Production lock-free ring buffers add power-of-two bitmasking and memory barriers across threads.

## 5. Code Walkthrough

1. [src/ring-buffer.js](src/ring-buffer.js) — Encapsulates capacity validation, modular \`head\`/\`tail\` arithmetic, overflow guard, and reference clearing.
2. [src/index.js](src/index.js) — Public module exports.
3. [tests/ring-buffer.test.js](tests/ring-buffer.test.js) — Verifies wrap-around FIFO behavior, overflow errors, and empty dequeue semantics.

## 6. Edge Cases & Failure Modes

1. **Invalid capacity (0 or negative):** Rejected eagerly in the constructor with \`RangeError\`.
2. **Wrap-around pointer collision:** Using explicit \`size\` prevents mistaking a full buffer for an empty buffer when \`head === tail\`.
3. **Reference retention:** Dequeued slots are overwritten with \`undefined\` so references can be garbage collected promptly.
4. **Overflow under burst traffic:** Throws an explicit overflow error instead of silently clobbering unread items.

## 7. Primary References & Further Exploration

- LMAX Disruptor paper (bounded ring-buffer architecture for low-latency messaging).
- Linux kernel \`kfifo\` circular buffer design.
- Experiment: restrict \`capacity\` to powers of two and replace \`% capacity\` with bitwise \`& (capacity - 1)\`.
`,
    "utf8",
  );
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("utils", () => {
  it("slugifies newsletter titles cleanly", () => {
    assert.equal(slugify("Coding Challenge #150 - WebSocket Server"), "websocket-server");
    assert.equal(
      slugify("Build Your Own Redis Server from first principles!"),
      "redis-server",
    );
    assert.equal(slugify("  HTTP/1.1   Load Balancer  "), "http-1-1-load-balancer");
  });

  it("parses SSH and HTTPS GitHub remote URLs", () => {
    assert.equal(
      parseGithubRepoUrl("git@github.com:vignesh-thangaraj/daily-coding-challenges.git"),
      "https://github.com/vignesh-thangaraj/daily-coding-challenges",
    );
    assert.equal(
      parseGithubRepoUrl("https://github.com/vignesh-thangaraj/daily-coding-challenges.git"),
      "https://github.com/vignesh-thangaraj/daily-coding-challenges",
    );
  });
});

describe("next-challenge allocator", () => {
  it("allocates sequential folders, scaffolds files, and blocks duplicate slugs", () => {
    const repo = createTempRepo();

    const first = allocateNextChallenge({
      topic: "Coding Challenge #150 - WebSocket Server",
      repoRoot: repo,
      scaffold: true,
      date: "2026-12-15",
    });

    assert.equal(first.number, 1);
    assert.equal(first.folder, "001-websocket-server");
    assert.equal(fs.existsSync(path.join(first.absolutePath, "package.json")), true);
    assert.equal(fs.existsSync(path.join(first.absolutePath, "src")), true);
    assert.equal(fs.existsSync(path.join(first.absolutePath, "tests")), true);
    assert.equal(fs.existsSync(path.join(first.absolutePath, "demo")), true);

    assert.throws(
      () => allocateNextChallenge({ topic: "WebSocket Server", repoRoot: repo }),
      /already exists/,
    );

    const second = allocateNextChallenge({
      topic: "Mini Redis Server",
      repoRoot: repo,
      scaffold: false,
    });
    assert.equal(second.number, 2);
    assert.equal(second.folder, "002-mini-redis-server");
  });
});

describe("validate-challenge quality gate", () => {
  it("passes a well-formed challenge with passing tests and demo", () => {
    const repo = createTempRepo();
    const info = allocateNextChallenge({ topic: "Ring Buffer", repoRoot: repo });
    populateValidChallenge(info.absolutePath);

    const res = validateChallenge(info.absolutePath);
    assert.equal(res.ok, true, res.errors.join("\n"));
    assert.equal(res.errors.length, 0);
  });

  it("rejects leaked newsletter promo/tracking text", () => {
    const repo = createTempRepo();
    const info = allocateNextChallenge({ topic: "Ring Buffer", repoRoot: repo });
    populateValidChallenge(info.absolutePath);

    const readmePath = path.join(info.absolutePath, "README.md");
    fs.appendFileSync(
      readmePath,
      "\nForwarded this email? Upgrade to paid via https://substack.com/redirect/2/abc\n",
    );

    const res = validateChallenge(info.absolutePath, { skipTests: true });
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes("Substack redirect link")));
    assert.ok(res.errors.some((e) => e.includes("Newsletter forward banner")));
  });

  it("rejects forbidden shortcut dependencies and broken walkthrough links", () => {
    const repo = createTempRepo();
    const info = allocateNextChallenge({ topic: "Ring Buffer", repoRoot: repo });
    populateValidChallenge(info.absolutePath, {
      pkg: { dependencies: { denque: "^2.1.0" } },
    });

    const fpPath = path.join(info.absolutePath, "FIRST_PRINCIPLES.md");
    fs.appendFileSync(fpPath, "\nSee [missing file](src/non-existent.js).\n");

    const res = validateChallenge(info.absolutePath, { skipTests: true });
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes('forbidden shortcut dependency "denque"')));
    assert.ok(res.errors.some((e) => e.includes('missing file "src/non-existent.js"')));
  });

  it("fails validation when the challenge's own automated tests fail", () => {
    const repo = createTempRepo();
    const info = allocateNextChallenge({ topic: "Ring Buffer", repoRoot: repo });
    populateValidChallenge(info.absolutePath, {
      testCode: `import assert from "node:assert/strict";
import { it } from "node:test";
it("fails intentionally", () => { assert.equal(1, 2); });
`,
    });

    const res = validateChallenge(info.absolutePath);
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes("Automated test suite failed")));
  });
});

describe("update-index & publish-challenge end-to-end", () => {
  it("updates README index, commits cleanly, and pushes to a real git remote", () => {
    const bareRemote = fs.mkdtempSync(path.join(os.tmpdir(), "dcc-bare-remote-"));
    tempDirs.push(bareRemote);

    const initBare = runCommand("git", ["init", "--bare", "-b", "main"], { cwd: bareRemote });
    assert.equal(initBare.status, 0, initBare.stderr);

    const repo = createTempRepo();
    assert.equal(runCommand("git", ["init", "-b", "main"], { cwd: repo }).status, 0);
    assert.equal(runCommand("git", ["config", "user.name", "openbot-test"], { cwd: repo }).status, 0);
    assert.equal(runCommand("git", ["config", "user.email", "openbot@test.local"], { cwd: repo }).status, 0);
    assert.equal(runCommand("git", ["remote", "add", "origin", bareRemote], { cwd: repo }).status, 0);
    assert.equal(runCommand("git", ["add", "README.md"], { cwd: repo }).status, 0);
    assert.equal(runCommand("git", ["commit", "-m", "chore: initial repo"], { cwd: repo }).status, 0);
    assert.equal(runCommand("git", ["push", "-u", "origin", "main"], { cwd: repo }).status, 0);

    const info = allocateNextChallenge({ topic: "Ring Buffer", repoRoot: repo });
    populateValidChallenge(info.absolutePath);

    // Before publish, index check should detect missing entry
    const preCheck = updateIndex({ repoRoot: repo, checkOnly: true });
    assert.equal(preCheck.changed, true);

    const published = publishChallenge({
      target: info.relativePath,
      repoRoot: repo,
      branch: "main",
    });

    assert.equal(published.committed, true);
    assert.equal(published.pushed, true);
    assert.equal(published.commitMessage, "feat(001): build Ring Buffer Queue from first principles");

    // Verify README index now contains the challenge and passes --check
    const postCheck = updateIndex({ repoRoot: repo, checkOnly: true });
    assert.equal(postCheck.changed, false);
    const readme = fs.readFileSync(path.join(repo, "README.md"), "utf8");
    assert.ok(readme.includes("[Ring Buffer Queue](challenges/001-ring-buffer/)"));
    assert.ok(readme.includes("challenges/001-ring-buffer/FIRST_PRINCIPLES.md"));
    assert.ok(readme.includes("**Total Challenges:** 1"));

    // Verify bare remote received the exact commit
    const remoteLog = runCommand("git", ["log", "-1", "--pretty=%s", "main"], { cwd: bareRemote });
    assert.equal(remoteLog.status, 0, remoteLog.stderr);
    assert.equal(remoteLog.stdout.trim(), "feat(001): build Ring Buffer Queue from first principles");
  });
});
