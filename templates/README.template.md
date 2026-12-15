# Challenge #{{NUMBER}} — {{TITLE}}

> {{SUMMARY}}

| Field | Value |
|---|---|
| **Domain** | {{DOMAIN}} |
| **Difficulty** | {{DIFFICULTY}} |
| **Language** | {{LANGUAGE}} (ESM, zero runtime dependencies) |
| **Date** | {{DATE}} |
| **Core Principles** | {{CORE_PRINCIPLES}} |

---

## Quick Mental Model

<!-- 3-5 sentences capturing the core insight of how this system works before opening the code. -->

## Recommended Reading Order

1. Read [`FIRST_PRINCIPLES.md`](FIRST_PRINCIPLES.md) to understand the constraints, invariants, and architecture.
2. Walk through `src/` in conceptual order:
   - `src/<primitive-1>.js` — ...
   - `src/<primitive-2>.js` — ...
   - `src/index.js` — ...
3. Inspect `tests/` to see the protocol/invariant edge cases being verified.
4. Run `demo/` to watch the system operate live.

## Run Locally

Requires **Node.js 18+**:

```bash
# Run the full automated test suite
npm test

# Run the live hands-on demo
npm run demo

# Start the server / CLI entrypoint (if applicable)
npm start
```

## Built From Scratch

- **Implemented from first principles:** <!-- list primitives built directly -->
- **Forbidden shortcuts avoided:** <!-- list high-level packages intentionally not used -->
