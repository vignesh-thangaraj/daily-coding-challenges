#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  getRepoRoot,
  padNumber,
  parseCliArgs,
  parseGithubRepoUrl,
  runCommand,
} from "./lib/utils.mjs";
import { updateIndex } from "./update-index.mjs";
import { resolveChallengePath, validateChallenge } from "./validate-challenge.mjs";

function gitOrThrow(repoRoot, args, label) {
  const res = runCommand("git", args, { cwd: repoRoot, timeoutMs: 60_000 });
  if (res.status !== 0) {
    throw new Error(`${label} failed:\n${(res.stderr || res.stdout).trim()}`);
  }
  return res.stdout.trim();
}

export function publishChallenge({
  target,
  repoRoot = getRepoRoot(),
  noCommit = false,
  noPush = false,
  skipDemo = false,
  branch,
}) {
  const challengeDir = resolveChallengePath(target, repoRoot);

  // 1. Strict validation (structure, docs, no shortcuts, tests + demo)
  const validation = validateChallenge(challengeDir, { skipDemo });
  if (!validation.ok) {
    const details = validation.errors.map((e) => `  - ${e}`).join("\n");
    throw new Error(`Validation failed for challenges/${validation.folder}:\n${details}`);
  }

  // 2. Regenerate root README.md index
  updateIndex({ repoRoot, checkOnly: false });

  const meta = validation.meta;
  const padded = padNumber(meta.number);
  const relChallenge = path.posix.join("challenges", validation.folder);
  const commitMessage = `feat(${padded}): build ${meta.title} from first principles`;

  let committed = false;
  let pushed = false;
  let resolvedBranch = branch || "main";

  if (!noCommit) {
    const currentBranch = runCommand("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
      cwd: repoRoot,
    });
    if (currentBranch.status === 0 && currentBranch.stdout.trim() && currentBranch.stdout.trim() !== "HEAD") {
      resolvedBranch = branch || currentBranch.stdout.trim();
    }

    // Stage only this challenge folder and the updated root README.md
    gitOrThrow(repoRoot, ["add", "--", relChallenge, "README.md"], "git add");

    // Check whether anything is staged before committing
    const stagedDiff = runCommand(
      "git",
      ["diff", "--cached", "--quiet", "--", relChallenge, "README.md"],
      { cwd: repoRoot },
    );
    if (stagedDiff.status === 1) {
      gitOrThrow(
        repoRoot,
        ["commit", "-m", commitMessage, "--", relChallenge, "README.md"],
        "git commit",
      );
      committed = true;
    }

    if (!noPush) {
      gitOrThrow(repoRoot, ["push", "-u", "origin", resolvedBranch], "git push");
      pushed = true;
    }
  }

  // Build clickable GitHub URLs if origin points to GitHub
  const remoteRes = runCommand("git", ["remote", "get-url", "origin"], { cwd: repoRoot });
  const githubBase = remoteRes.status === 0 ? parseGithubRepoUrl(remoteRes.stdout) : null;
  const folderUrl = githubBase
    ? `${githubBase}/tree/${resolvedBranch}/${relChallenge}`
    : null;
  const principlesUrl = githubBase
    ? `${githubBase}/blob/${resolvedBranch}/${relChallenge}/FIRST_PRINCIPLES.md`
    : null;

  return {
    folder: validation.folder,
    relativePath: relChallenge,
    title: meta.title,
    commitMessage,
    committed,
    pushed,
    branch: resolvedBranch,
    notes: validation.notes,
    folderUrl,
    principlesUrl,
  };
}

function main() {
  const { positional, flags } = parseCliArgs(process.argv.slice(2));
  if (flags.help || positional.length === 0) {
    console.log(`Usage:
  node scripts/publish-challenge.mjs <challenges/NNN-slug> [--no-push] [--no-commit] [--skip-demo] [--branch main]`);
    process.exit(flags.help ? 0 : 1);
  }

  const repoRoot = typeof flags.repo === "string" ? getRepoRoot(flags.repo) : getRepoRoot();
  try {
    const res = publishChallenge({
      target: positional[0],
      repoRoot,
      noCommit: Boolean(flags["no-commit"]),
      noPush: Boolean(flags["no-push"]),
      skipDemo: Boolean(flags["skip-demo"]),
      branch: typeof flags.branch === "string" ? flags.branch : undefined,
    });

    console.log(`Validated: ${res.relativePath} (${res.notes.join("; ")})`);
    console.log(`Commit:    ${res.committed ? res.commitMessage : "skipped / no changes"}`);
    console.log(`Push:      ${res.pushed ? `pushed to origin/${res.branch}` : "skipped"}`);
    if (res.folderUrl) {
      console.log(`Folder:    ${res.folderUrl}`);
      console.log(`Guide:     ${res.principlesUrl}`);
    }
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
