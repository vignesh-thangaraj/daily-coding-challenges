#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getRepoRoot, listAllChallenges, padNumber, parseCliArgs } from "./lib/utils.mjs";

const STATS_START = "<!-- CHALLENGE_STATS_START -->";
const STATS_END = "<!-- CHALLENGE_STATS_END -->";
const INDEX_START = "<!-- CHALLENGE_INDEX_START -->";
const INDEX_END = "<!-- CHALLENGE_INDEX_END -->";

function escapePipe(str) {
  return String(str ?? "").replaceAll("|", "\\|");
}

function replaceBlock(content, startMarker, endMarker, replacement) {
  const startIdx = content.indexOf(startMarker);
  const endIdx = content.indexOf(endMarker);
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error(`Missing or malformed markers in README.md: ${startMarker} ... ${endMarker}`);
  }
  const before = content.slice(0, startIdx + startMarker.length);
  const after = content.slice(endIdx);
  return `${before}\n${replacement}\n${after}`;
}

export function renderIndexSections(challenges) {
  if (challenges.length === 0) {
    const stats =
      "**Total Challenges:** 0 · **Domains Covered:** 0 · **Last Updated:** _Not yet populated_";
    const table = [
      "| # | Date | Challenge | Domain | Difficulty | Lang | Core Principles |",
      "|---|---|---|---|---|---|---|",
      "| — | — | _No challenges published yet. Send a challenge to `openbot` to create `001-...`!_ | — | — | — | — |",
    ].join("\n");
    return { stats, table };
  }

  const domains = new Set(challenges.map((c) => c.meta.domain).filter(Boolean));
  const latestDate = challenges
    .map((c) => c.meta.date)
    .filter(Boolean)
    .sort()
    .at(-1);

  const stats = `**Total Challenges:** ${challenges.length} · **Domains Covered:** ${domains.size} · **Last Updated:** ${latestDate ?? "—"}`;

  const rows = [
    "| # | Date | Challenge | Domain | Difficulty | Lang | Core Principles |",
    "|---|---|---|---|---|---|---|",
  ];

  for (const { folder, meta } of challenges) {
    const num = padNumber(meta.number);
    const challengeLink = `[${escapePipe(meta.title)}](challenges/${folder}/) ([principles](challenges/${folder}/FIRST_PRINCIPLES.md))`;
    const principles = (meta.corePrinciples ?? []).map(escapePipe).join(", ");
    rows.push(
      `| ${num} | ${escapePipe(meta.date)} | ${challengeLink} | ${escapePipe(meta.domain)} | ${escapePipe(meta.difficulty)} | ${escapePipe(meta.language)} | ${principles} |`,
    );
  }

  return { stats, table: rows.join("\n") };
}

export function updateIndex({ repoRoot = getRepoRoot(), checkOnly = false } = {}) {
  const readmePath = path.join(repoRoot, "README.md");
  if (!fs.existsSync(readmePath)) {
    throw new Error(`README.md not found at ${readmePath}`);
  }

  const challenges = listAllChallenges(repoRoot);
  const { stats, table } = renderIndexSections(challenges);

  const original = fs.readFileSync(readmePath, "utf8");
  let updated = replaceBlock(original, STATS_START, STATS_END, stats);
  updated = replaceBlock(updated, INDEX_START, INDEX_END, table);

  const changed = updated !== original;
  if (changed && !checkOnly) {
    fs.writeFileSync(readmePath, updated, "utf8");
  }

  return {
    changed,
    count: challenges.length,
    readmePath,
  };
}

function main() {
  const { flags } = parseCliArgs(process.argv.slice(2));
  if (flags.help) {
    console.log(`Usage:
  node scripts/update-index.mjs [--check] [--repo <path>]`);
    process.exit(0);
  }

  const repoRoot = typeof flags.repo === "string" ? getRepoRoot(flags.repo) : getRepoRoot();
  const checkOnly = Boolean(flags.check);

  try {
    const result = updateIndex({ repoRoot, checkOnly });
    if (checkOnly) {
      if (result.changed) {
        console.error("README.md Challenge Index is out of date. Run: npm run index");
        process.exit(1);
      }
      console.log(`README.md Challenge Index is up to date (${result.count} challenge(s)).`);
      process.exit(0);
    }

    console.log(
      result.changed
        ? `Updated README.md Challenge Index (${result.count} challenge(s)).`
        : `README.md Challenge Index already up to date (${result.count} challenge(s)).`,
    );
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main();
}
