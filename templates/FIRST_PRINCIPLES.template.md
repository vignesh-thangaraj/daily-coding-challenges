# First Principles: {{TITLE}}

> Start from fundamental constraints, derive the invariants, then trace how every module in `src/` enforces them.

## 1. Fundamental Problem & Constraints

<!--
Explain WHY this system exists from first principles:
- What fundamental limitation in hardware, networking, storage, or earlier abstractions forced this design?
- What problem breaks if you try the naive approach?
-->

## 2. Core Invariants & Specification

<!--
State the non-negotiable laws, protocol rules, data structure invariants, or mathematical properties.
Include concrete wire layouts, bit diagrams, or formulas when relevant.
-->

| Invariant | Why It Must Hold | Where Enforced |
|---|---|---|
| Example invariant | Consequence if violated | `src/<file>.js` → `fnName()` |

## 3. Architecture & Data Flow

<!-- Include a clean Mermaid diagram (flowchart or sequenceDiagram or stateDiagram-v2) showing the exact modules in src/. -->

```mermaid
flowchart LR
  Input["Input / Wire Bytes"] --> Parser["src/parser.js"]
  Parser --> Engine["src/engine.js"]
  Engine --> Output["Output / State"]
```

## 4. Built-From-Scratch Boundaries & Trade-offs

- **Built directly from low-level primitives:** ...
- **Standard library foundations used:** (e.g., `node:net`, `node:crypto`, `node:fs`)
- **Deliberate simplifications vs. production systems:** (e.g., single-process vs. multi-node, no TLS termination, bounded memory)
- **Key design trade-offs made:** Why this design was chosen over alternatives.

## 5. Code Walkthrough

Walk through the verified implementation in reading order. Every file path below must exist in this challenge folder.

1. **[`src/<file-1>.js`](src/<file-1>.js)** — Role, key functions, and invariants enforced.
2. **[`src/<file-2>.js`](src/<file-2>.js)** — Role, key functions, and invariants enforced.
3. **[`tests/<test-1>.test.js`](tests/<test-1>.test.js)** — What properties and failure modes are proven.

## 6. Edge Cases & Failure Modes

<!-- List 4+ real-world edge cases (e.g., partial TCP reads, malformed frames, crash recovery, backpressure, concurrency races) and show how the code handles each. -->

1. **Edge case 1:** What can go wrong → how `src/...` prevents it → which test proves it.

## 7. Primary References & Further Exploration

- **Primary specs / RFCs / papers:** (Cite real RFCs, papers, or standards — no newsletter fluff.)
- **Hands-on experiments to deepen understanding:**
  1. Modify `src/...` to observe what breaks when an invariant is relaxed.
  2. Extend `src/...` with a real production feature (e.g., compression, persistence, metrics).
