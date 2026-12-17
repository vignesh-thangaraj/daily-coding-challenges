# Daily Coding Challenges — First-Principles Engineering Lab

A self-growing repository of real-world software systems built **from first principles** in clean, minimal-dependency JavaScript (ESM) by `openbot` on demand.

Every challenge lives in its own self-contained folder under [`challenges/`](challenges/) with:
- A deep **`FIRST_PRINCIPLES.md`** study guide (constraints, invariants, architecture diagrams, trade-offs, and a code walkthrough)
- Modular, zero-magic **`src/`** code built from low-level primitives (no high-level shortcuts)
- Automated **`tests/`** verified passing before every push
- A live **`demo/`** script so you can observe the system in action

---

## Challenge Index

<!-- CHALLENGE_STATS_START -->
**Total Challenges:** 3 · **Domains Covered:** 2 · **Last Updated:** 2026-12-17
<!-- CHALLENGE_STATS_END -->

<!-- CHALLENGE_INDEX_START -->
| # | Date | Challenge | Domain | Difficulty | Lang | Core Principles |
|---|---|---|---|---|---|---|
| 001 | 2026-12-15 | [Consistent Hashing Ring](challenges/001-consistent-hashing/) ([principles](challenges/001-consistent-hashing/FIRST_PRINCIPLES.md)) | Data Structures & Algorithms | Intermediate | JavaScript | Hash-space ordering, Virtual nodes, Lower-bound search, Minimal remapping |
| 002 | 2026-12-15 | [WebSocket Server (RFC 6455)](challenges/002-websocket-server/) ([principles](challenges/002-websocket-server/FIRST_PRINCIPLES.md)) | Networking | Advanced | JavaScript | HTTP upgrade, Incremental byte parsing, Client masking, Fragmented messages, Close state machine |
| 003 | 2026-12-17 | [TCP and UDP Echo Protocols](challenges/003-tcp-udp-protocols/) ([principles](challenges/003-tcp-udp-protocols/FIRST_PRINCIPLES.md)) | Networking | Intermediate | JavaScript | Stream framing, Datagram boundaries, Length fields, Request IDs, Payload limits |
<!-- CHALLENGE_INDEX_END -->

---

## How Each Challenge Folder Is Structured

```text
challenges/001-websocket-server/
├── README.md               # Start here: problem summary, quick mental model, how to run
├── FIRST_PRINCIPLES.md     # Deep study guide: constraints, invariants, diagrams, code walkthrough
├── src/                    # Modular implementation from first principles (1 file = 1 concept)
├── tests/                  # Automated unit + protocol/edge-case tests (`node --test`)
├── demo/                   # Hands-on runnable demo showing the system live
├── CHALLENGE_META.json     # Machine-readable metadata used to build the index above
└── package.json            # Self-contained scripts (`npm test`, `npm run demo`, `npm start`)
```

---

## Running Any Challenge Locally

Requires **Node.js 18+** (no global build tools or heavy dependencies required):

```bash
cd challenges/001-websocket-server
npm test          # Run the automated test suite (node --test)
npm run demo      # Run the interactive/live demonstration
```

---

## How `openbot` Works

1. Send `openbot` any coding challenge prompt — a topic like `"WebSocket server"`, a forwarded newsletter email, or `"pick today's challenge"`.
2. `openbot` follows [`skills/daily-coding-challenge/SKILL.md`](skills/daily-coding-challenge/SKILL.md) and [`AGENTS.md`](AGENTS.md):
   - Strips marketing/newsletter clutter and re-derives the engineering problem from first principles
   - Allocates the next sequential folder via `node scripts/next-challenge.mjs`
   - Writes modular JavaScript (`src/`), tests (`tests/`), a live demo (`demo/`), and study docs (`FIRST_PRINCIPLES.md` & `README.md`)
   - Validates structure, verifies zero forbidden shortcuts, runs all tests, updates this index, commits, and pushes directly to `main` via `node scripts/publish-challenge.mjs`
3. Open GitHub (or `git pull`) to study `FIRST_PRINCIPLES.md`, inspect the code, and run the demo.

See [`docs/CURRICULUM_IDEAS.md`](docs/CURRICULUM_IDEAS.md) for curated topics when asking for a fresh challenge.
