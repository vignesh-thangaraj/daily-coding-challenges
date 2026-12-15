# AGENTS.md — Rules for `openbot` and Coding Agents

This repository is a daily **first-principles software engineering study lab**. When asked to build a coding challenge in this repository, follow these rules strictly.

## Core Philosophy

1. **Design from first principles, never copy a tutorial or newsletter.**
   - If the user pastes a forwarded newsletter (e.g., Substack / John Crickett's *Coding Challenges*), strip all promo text, subscribe links, tracking URLs, and author boilerplate.
   - Re-derive the system from fundamental constraints: protocol RFCs, OS/network/storage primitives, data structures, invariants, and failure modes.
2. **Build from scratch — forbid high-level shortcuts.**
   - Implement the core mechanism using standard library primitives (e.g., `node:net` for TCP/WebSocket/Redis/HTTP servers, `node:crypto` for hashing/HMAC, `node:fs` for WAL/B-tree/LSM storage, raw byte buffers for binary protocols).
   - Never import a library that solves the challenge's core problem (e.g., never use `ws` for a WebSocket challenge, never use `express` for an HTTP server challenge, never use `better-sqlite3` for a storage engine challenge).
3. **JavaScript (ESM) by default, zero unnecessary dependencies.**
   - Default language is modern **JavaScript (ESM)** with `"type": "module"` in `package.json`, compatible with **Node.js 18+**.
   - Use Node's built-in test runner (`node:test` + `node:assert/strict`) so every challenge works with zero `npm install` overhead.
   - Only switch language (e.g. Python, Go, TypeScript) when the user explicitly requests it.
4. **Optimize for human study on GitHub.**
   - Keep `src/` modular: **one file per core concept** (e.g., `handshake.js`, `frame.js`, `connection.js`, `server.js`).
   - Write concise **why** comments explaining invariants, bit layouts, edge cases, and trade-offs — not redundant comments restating obvious syntax.
   - Write `FIRST_PRINCIPLES.md` **after** the code passes all tests so every file path, function name, and diagram matches the final verified implementation.

## Mandatory Publishing Workflow

1. Pull latest changes first: `git pull --ff-only`
2. Allocate the next numbered challenge directory:
   ```bash
   node scripts/next-challenge.mjs "<short-topic-slug>" --scaffold
   ```
3. Implement the challenge inside `challenges/<NNN-slug>/`:
   - `package.json` (`"type": "module"`, `"test"`, `"demo"`, `"start"` scripts, zero runtime dependencies)
   - `src/` (modular first-principles implementation)
   - `tests/` (real unit + protocol/boundary/adversarial tests using `node:test`)
   - `demo/` (self-contained runnable demonstration that exits cleanly on completion)
   - `FIRST_PRINCIPLES.md` (following `templates/FIRST_PRINCIPLES.template.md`)
   - `README.md` (following `templates/README.template.md`)
   - `CHALLENGE_META.json` (conforming to `templates/CHALLENGE_META.schema.json`)
4. Run tests and iterate until 100% pass:
   ```bash
   node scripts/validate-challenge.mjs challenges/<NNN-slug>
   ```
5. Publish (re-validates, updates root `README.md` index, commits, and pushes to `origin main`):
   ```bash
   node scripts/publish-challenge.mjs challenges/<NNN-slug>
   ```
6. Reply to the user with:
   - The direct GitHub folder URL and `FIRST_PRINCIPLES.md` URL
   - 3–5 concise bullets summarizing the core first principles implemented
   - Commands to run the tests and demo locally

## Never Push Broken or Unverified Code

- Never skip `scripts/validate-challenge.mjs` or `scripts/publish-challenge.mjs`.
- Never commit `.env`, secrets, `node_modules/`, or temporary files.
- Never include Substack redirect URLs, "Upgrade to paid", or newsletter boilerplate inside any committed file.
