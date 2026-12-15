---
name: daily-coding-challenge
description: Design and implement a real-world coding challenge from first principles in clean JavaScript (ESM), verify all automated tests pass, write a deep FIRST_PRINCIPLES.md study guide, and commit & push the new numbered folder to the daily-coding-challenges GitHub repository. Trigger whenever the user sends a coding challenge topic, pastes or forwards a coding challenge newsletter/email (such as John Crickett's Substack), specifies a custom folder name for a challenge, or asks for today's daily coding challenge.
metadata:
  openclaw:
    emoji: "🧪"
    requires:
      bins: ["node", "git"]
---

# Daily Coding Challenge — First-Principles Builder Skill

Build an original, working, tested software engineering implementation from **first principles** and publish it to `https://github.com/vignesh-thangaraj/daily-coding-challenges` so the user can check it out on GitHub, run it, and deeply understand its underlying principles.

## 1. Locate & Sync the Repository

1. Resolve the local clone directory:
   - Use `$DAILY_CHALLENGES_REPO` if set; otherwise default to `~/daily-coding-challenges`.
   - If the repository does not exist at that path yet, report the missing path and ask the user to clone `https://github.com/vignesh-thangaraj/daily-coding-challenges` (see `docs/RASPBERRY_PI_SETUP.md`).
2. `cd` into the repository and pull the latest `main` branch cleanly:
   ```bash
   git pull --ff-only
   ```
   (If the repo is on an unborn branch or has no upstream yet, check `git status` and continue carefully.)

## 2. Parse the User's Request & Strip Newsletter Clutter

The user may trigger this skill in three ways:
- **Forwarded email / newsletter snippet** (e.g., Substack / John Crickett's *Coding Challenges*):
  - Extract **only** the core technical problem (e.g., *"WebSocket Server"*, *"Redis Server"*, *"DNS Resolver"*) and any specific requirement or folder name the user asked for.
  - **Completely discard** promotional text, *"Forwarded this email?"*, *"Upgrade to paid"*, Substack redirect/tracking URLs, author bios, and newsletter step numbering.
  - **Do NOT copy or mirror the newsletter's structure.** Re-derive the entire system design independently from first principles (RFCs, OS/network/storage constraints, invariants, failure modes).
- **Direct topic prompt** (e.g., `"build a rate limiter"`, `"challenge: mini git"`, `"build a load balancer in python"`):
  - Extract the topic, optional custom folder name if requested, and target language (**JavaScript (ESM)** by default unless another language is explicitly requested).
- **Open-ended / no topic** (e.g., `"give me today's coding challenge"` or `"pick a storage challenge"`):
  - List existing folders under `challenges/` and read `docs/CURRICULUM_IDEAS.md`.
  - Pick an unbuilt topic (matching any requested domain/difficulty) so no challenge is ever duplicated.

## 3. Allocate the Challenge Folder

Run the repo's folder allocator to reserve the next sequential folder (`challenges/001-<slug>/`, `challenges/002-<slug>/`, ...):

```bash
node scripts/next-challenge.mjs "<short-kebab-slug>" --scaffold
```

- Pass `--folder <exact-name>` ONLY if the user explicitly demanded a specific custom folder name without auto-numbering; otherwise always let `next-challenge.mjs` assign `NNN-<slug>` (e.g., `001-websocket-server`).
- If `next-challenge.mjs` reports a duplicate slug, pick a distinct, more specific slug or ask the user whether they want a variant (e.g., `websocket-server-v2` or `websocket-pubsub`).

## 4. Design From First Principles (Before Coding)

Before writing code, derive and lock in:
1. **Fundamental Constraints:** Why does this system exist? What lower-level limitation (TCP byte streams, disk seek/crash safety, lock contention, clock skew, memory bounds) shapes its design?
2. **Core Invariants:** 4–7 exact protocol/algorithmic laws that must NEVER break (e.g., for WebSocket: RFC 6455 accept key `base64(sha1(key + GUID))`, client-to-server frames MUST be masked, server-to-client frames MUST NOT be masked, fragmented TCP reads must buffer cleanly across packet boundaries).
3. **Zero-Shortcut Boundaries:** Explicitly decide which core primitives to build from scratch using only standard library APIs (`node:net`, `node:dgram`, `node:crypto`, `node:fs`, `node:http`, `Buffer`, etc.) and which high-level libraries are **forbidden** (e.g., no `ws`, no `express`, no `ioredis`, no `better-sqlite3`).
4. **Module Architecture:** Plan 3–6 focused files under `src/` where **1 file = 1 core concept** (avoid dumping everything into a single monolith).

## 5. Implement Clean, Modular Code, Tests & Demo

Inside the allocated folder `challenges/<NNN-slug>/`, write:

1. **`package.json`**:
   - `"type": "module"`, zero runtime `dependencies` (unless the user explicitly requested a non-JS language or unavoidable binding).
   - Scripts:
     - `"test": "node --test tests/*.test.js"` (or explicit test command for another language)
     - `"demo": "node demo/demo.js"`
     - `"start": "node src/index.js"` (or CLI/server entrypoint)
2. **`src/` (JavaScript ESM, Node.js 18+ compatible)**:
   - Clean, readable, idiomatic modern JavaScript.
   - One module per core concept (e.g., `src/handshake.js`, `src/frame.js`, `src/connection.js`, `src/server.js`, `src/index.js`).
   - Write concise **why** comments explaining invariants, bit-packing, state transitions, and subtle edge cases. Do NOT write noisy comments explaining obvious syntax.
   - Ensure resources (sockets, timers, file handles, servers) always support clean shutdown (`close()`) so tests and demos never hang.
3. **`tests/` (Real Automated Verification using `node:test` + `node:assert/strict`)**:
   - Unit tests for every core primitive (parsers, encoders, state machines, algorithms).
   - End-to-end / integration tests exercising the full system (use ephemeral port `0` for network servers and `os.tmpdir()` cleaned up in `after()` for storage engines!).
   - **Adversarial & boundary tests**: partial/chunked TCP reads, oversized or malformed inputs, invalid state transitions, concurrent requests, graceful close/recovery.
4. **`demo/demo.js`**:
   - A self-contained script that starts the system, demonstrates 3–5 concrete scenarios with clear annotated console output (e.g., hex frame dumps, protocol handshakes, latency/throughput or state transitions), tears down cleanly, and exits with code `0` within a few seconds.

## 6. Run Tests & Self-Heal Until 100% Green

Run the test suite and demo:

```bash
cd challenges/<NNN-slug>
npm test
npm run demo
```

- If ANY test fails, throws, or hangs, diagnose the root cause from first principles, fix `src/` or `tests/`, and re-run until **all tests pass** and `demo` exits cleanly with code `0`.

## 7. Write Study Docs Grounded in the Verified Code

**Only after tests pass**, write the study documentation referencing the **exact** files and functions that exist in `src/` and `tests/`:

1. **`FIRST_PRINCIPLES.md`** — Follow `templates/FIRST_PRINCIPLES.template.md` strictly, filling all 7 numbered sections thoroughly:
   - `## 1. Fundamental Problem & Constraints`
   - `## 2. Core Invariants & Specification` (include invariants table + wire/bit/data layout diagrams)
   - `## 3. Architecture & Data Flow` (include a Mermaid diagram mapping the real `src/` files)
   - `## 4. Built-From-Scratch Boundaries & Trade-offs`
   - `## 5. Code Walkthrough` (link every key file in `src/` and `tests/` in reading order — every linked path MUST exist!)
   - `## 6. Edge Cases & Failure Modes`
   - `## 7. Primary References & Further Exploration` (real RFCs/papers + 2–3 hands-on experiments)
2. **`README.md`** — Follow `templates/README.template.md` (crisp summary, quick mental model, recommended reading order, exact run/test/demo commands).
3. **`CHALLENGE_META.json`** — Must strictly conform to `templates/CHALLENGE_META.schema.json` (accurate `number`, `slug`, `folder`, today's ISO `date`, `title`, valid `domain`, `difficulty`, `language`, `summary`, `corePrinciples`, `fromScratchPrimitives`, `forbiddenShortcuts`, `entryPoints`).

## 8. Validate, Update Index, Commit & Push to `main`

From the repository root, run the all-in-one publisher:

```bash
node scripts/publish-challenge.mjs challenges/<NNN-slug>
```

This script automatically:
1. Runs `scripts/validate-challenge.mjs` (verifies folder structure, JSON metadata schema, all 7 `FIRST_PRINCIPLES.md` sections, zero Substack/newsletter leaks, zero forbidden dependencies, valid walkthrough links, passing test suite, and clean demo run).
2. Regenerates the root `README.md` Challenge Index table and stats via `scripts/update-index.mjs`.
3. Commits `challenges/<NNN-slug>` and root `README.md` with `feat(<NNN>): build <Title> from first principles`.
4. Pushes directly to `origin main` and prints the GitHub URLs.

If validation fails, fix every reported issue and re-run `node scripts/publish-challenge.mjs challenges/<NNN-slug>`. Never push manually around a failing validation check.

## 9. Reply to the User

Once `publish-challenge.mjs` succeeds, reply concisely with:
- **GitHub Folder:** `https://github.com/vignesh-thangaraj/daily-coding-challenges/tree/main/challenges/<NNN-slug>`
- **Study Guide:** `https://github.com/vignesh-thangaraj/daily-coding-challenges/blob/main/challenges/<NNN-slug>/FIRST_PRINCIPLES.md`
- **Core Principles Covered:** 3–5 crisp bullets summarizing what was built from scratch and why
- **Test Summary & Local Commands:** test pass count + `cd challenges/<NNN-slug> && npm test && npm run demo`
