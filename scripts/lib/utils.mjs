import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ALLOWED_DOMAINS = new Set([
  "Networking",
  "Storage & Databases",
  "Distributed Systems",
  "Compilers & Parsers",
  "OS & Runtime",
  "Cryptography & Security",
  "Concurrency",
  "Developer Tooling",
  "Data Structures & Algorithms",
]);

export const ALLOWED_DIFFICULTIES = new Set([
  "Foundational",
  "Intermediate",
  "Advanced",
]);

export const ALLOWED_LANGUAGES = new Set([
  "JavaScript",
  "TypeScript",
  "Python",
  "Go",
  "Rust",
  "Java",
]);

export function getRepoRoot(customRepo) {
  if (customRepo) {
    return path.resolve(customRepo);
  }
  return path.resolve(__dirname, "../..");
}

export function padNumber(num) {
  return String(num).padStart(3, "0");
}

export function todayIsoDate(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Normalize a raw topic or newsletter title into a clean kebab-case slug.
 * Strips common newsletter prefixes like "Coding Challenge #150 -" or "Build your own".
 */
export function slugify(rawInput) {
  if (typeof rawInput !== "string") return "";

  let cleaned = rawInput
    .replace(/coding\s+challenge\s*#?\d+\s*[-:–—]*/gi, " ")
    .replace(/\bbuild\s+your\s+own\b/gi, " ")
    .replace(/\bfrom\s+first\s+principles\b/gi, " ")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");

  if (cleaned.length > 60) {
    cleaned = cleaned.slice(0, 60).replace(/-+$/g, "");
  }

  return cleaned;
}

export function getChallengesRoot(repoRoot) {
  return path.join(repoRoot, "challenges");
}

export function listChallengeDirs(repoRoot) {
  const challengesRoot = getChallengesRoot(repoRoot);
  if (!fs.existsSync(challengesRoot)) {
    return [];
  }

  return fs
    .readdirSync(challengesRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
    .map((entry) => ({
      folder: entry.name,
      dir: path.join(challengesRoot, entry.name),
    }))
    .sort((a, b) => a.folder.localeCompare(b.folder));
}

export function loadChallengeMeta(challengeDir) {
  const metaPath = path.join(challengeDir, "CHALLENGE_META.json");
  if (!fs.existsSync(metaPath)) {
    return null;
  }
  const raw = fs.readFileSync(metaPath, "utf8");
  return JSON.parse(raw);
}

export function listAllChallenges(repoRoot) {
  const dirs = listChallengeDirs(repoRoot);
  const items = [];

  for (const { folder, dir } of dirs) {
    const metaPath = path.join(dir, "CHALLENGE_META.json");
    if (!fs.existsSync(metaPath)) continue;
    const meta = loadChallengeMeta(dir);
    items.push({ folder, dir, meta });
  }

  items.sort((a, b) => {
    const numDiff = (a.meta?.number ?? 0) - (b.meta?.number ?? 0);
    if (numDiff !== 0) return numDiff;
    return a.folder.localeCompare(b.folder);
  });

  return items;
}

export function findFilesRecursive(rootDir, predicate = () => true) {
  const results = [];
  if (!fs.existsSync(rootDir)) return results;

  function walk(currentDir) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name === "node_modules" || entry.name === ".git") continue;
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && predicate(fullPath, entry.name)) {
        results.push(fullPath);
      }
    }
  }

  walk(rootDir);
  results.sort();
  return results;
}

export function parseGithubRepoUrl(remoteUrl) {
  if (!remoteUrl) return null;
  const trimmed = remoteUrl.trim();

  // git@github.com:owner/repo.git
  const sshMatch = trimmed.match(/^git@github\.com:([^/]+)\/(.+?)(?:\.git)?$/);
  if (sshMatch) {
    return `https://github.com/${sshMatch[1]}/${sshMatch[2]}`;
  }

  // https://github.com/owner/repo.git
  const httpsMatch = trimmed.match(/^https?:\/\/github\.com\/([^/]+)\/(.+?)(?:\.git)?$/);
  if (httpsMatch) {
    return `https://github.com/${httpsMatch[1]}/${httpsMatch[2]}`;
  }

  return null;
}

export function runCommand(cmd, args, options = {}) {
  const { cwd, timeoutMs = 60_000, env } = options;
  const res = spawnSync(cmd, args, {
    cwd,
    env: env ?? process.env,
    encoding: "utf8",
    timeout: timeoutMs,
    maxBuffer: 10 * 1024 * 1024,
  });

  const timedOut = Boolean(res.error && res.error.code === "ETIMEDOUT");
  return {
    status: res.status,
    stdout: res.stdout ?? "",
    stderr: res.stderr ?? "",
    timedOut,
    error: res.error ?? null,
  };
}

export function parseCliArgs(argv) {
  const positional = [];
  const flags = {};

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith("--")) {
      const eqIdx = token.indexOf("=");
      if (eqIdx !== -1) {
        const key = token.slice(2, eqIdx);
        const val = token.slice(eqIdx + 1);
        flags[key] = val;
      } else {
        const key = token.slice(2);
        const next = argv[i + 1];
        if (next && !next.startsWith("--")) {
          flags[key] = next;
          i += 1;
        } else {
          flags[key] = true;
        }
      }
    } else {
      positional.push(token);
    }
  }

  return { positional, flags };
}
