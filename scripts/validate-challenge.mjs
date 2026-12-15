#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ALLOWED_DIFFICULTIES,
  ALLOWED_DOMAINS,
  ALLOWED_LANGUAGES,
  findFilesRecursive,
  getRepoRoot,
  listChallengeDirs,
  padNumber,
  parseCliArgs,
  runCommand,
} from "./lib/utils.mjs";

const NEWSLETTER_LEAK_PATTERNS = [
  { label: "Substack redirect link", regex: /substack\.com\/redirect/i },
  { label: "Newsletter forward banner", regex: /Forwarded this email\?/i },
  { label: "Paid subscription CTA", regex: /Upgrade to paid/i },
  { label: "Email UTM campaign link", regex: /utm_campaign=email-/i },
  { label: "Substack app-link tracker", regex: /substack\.com\/app-link\/post/i },
];

const UNREPLACED_TEMPLATE_PATTERNS = [
  { label: "Template placeholder", regex: /\{\{(NUMBER|TITLE|SUMMARY|DOMAIN|DIFFICULTY|LANGUAGE|DATE|CORE_PRINCIPLES)\}\}/ },
  { label: "Placeholder TODO text", regex: /\bTODO:\s*Replace with/i },
  { label: "Template example file reference", regex: /src\/<(file-1|primitive-1)>\.js/ },
];

const REQUIRED_FP_SECTIONS = [
  { label: "Section 1 (Fundamental Problem & Constraints)", regex: /^##\s+1\.\s+/m },
  { label: "Section 2 (Core Invariants & Specification)", regex: /^##\s+2\.\s+/m },
  { label: "Section 3 (Architecture & Data Flow)", regex: /^##\s+3\.\s+/m },
  { label: "Section 4 (Built-From-Scratch Boundaries & Trade-offs)", regex: /^##\s+4\.\s+/m },
  { label: "Section 5 (Code Walkthrough)", regex: /^##\s+5\.\s+/m },
  { label: "Section 6 (Edge Cases & Failure Modes)", regex: /^##\s+6\.\s+/m },
  { label: "Section 7 (Primary References & Further Exploration)", regex: /^##\s+7\.\s+/m },
];

export function resolveChallengePath(target, repoRoot) {
  if (!target) {
    throw new Error("Missing challenge path (e.g., challenges/001-websocket-server)");
  }
  if (path.isAbsolute(target) && fs.existsSync(target)) {
    return target;
  }
  const direct = path.resolve(repoRoot, target);
  if (fs.existsSync(direct)) {
    return direct;
  }
  const underChallenges = path.resolve(repoRoot, "challenges", target);
  if (fs.existsSync(underChallenges)) {
    return underChallenges;
  }
  throw new Error(`Challenge directory not found: ${target}`);
}

function validateMeta(meta, folderName, errors) {
  const requiredFields = [
    "number",
    "slug",
    "folder",
    "date",
    "title",
    "domain",
    "difficulty",
    "language",
    "summary",
    "corePrinciples",
    "fromScratchPrimitives",
    "forbiddenShortcuts",
    "entryPoints",
  ];

  for (const field of requiredFields) {
    if (meta[field] === undefined || meta[field] === null) {
      errors.push(`CHALLENGE_META.json missing required field "${field}"`);
    }
  }

  if (!Number.isInteger(meta.number) || meta.number < 1) {
    errors.push(`CHALLENGE_META.json "number" must be a positive integer`);
  }

  if (typeof meta.slug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(meta.slug)) {
    errors.push(`CHALLENGE_META.json "slug" must be lowercase kebab-case`);
  }

  if (meta.folder !== folderName) {
    errors.push(`CHALLENGE_META.json "folder" (${meta.folder}) must match directory name (${folderName})`);
  }

  const prefixMatch = folderName.match(/^(\d{3})-(.+)$/);
  if (prefixMatch && Number.isInteger(meta.number)) {
    const expectedPrefix = padNumber(meta.number);
    if (prefixMatch[1] !== expectedPrefix) {
      errors.push(
        `Folder prefix "${prefixMatch[1]}" does not match CHALLENGE_META.json number (${expectedPrefix})`,
      );
    }
  }

  if (typeof meta.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) {
    errors.push(`CHALLENGE_META.json "date" must match YYYY-MM-DD`);
  }

  if (typeof meta.title !== "string" || meta.title.trim().length < 3 || /^TODO/i.test(meta.title)) {
    errors.push(`CHALLENGE_META.json "title" must be a real challenge title`);
  }

  if (!ALLOWED_DOMAINS.has(meta.domain)) {
    errors.push(
      `CHALLENGE_META.json "domain" (${meta.domain}) must be one of: ${[...ALLOWED_DOMAINS].join(", ")}`,
    );
  }

  if (!ALLOWED_DIFFICULTIES.has(meta.difficulty)) {
    errors.push(
      `CHALLENGE_META.json "difficulty" (${meta.difficulty}) must be one of: ${[...ALLOWED_DIFFICULTIES].join(", ")}`,
    );
  }

  if (!ALLOWED_LANGUAGES.has(meta.language)) {
    errors.push(
      `CHALLENGE_META.json "language" (${meta.language}) must be one of: ${[...ALLOWED_LANGUAGES].join(", ")}`,
    );
  }

  if (typeof meta.summary !== "string" || meta.summary.trim().length < 15 || /^TODO/i.test(meta.summary)) {
    errors.push(`CHALLENGE_META.json "summary" must be at least 15 characters`);
  }

  if (!Array.isArray(meta.corePrinciples) || meta.corePrinciples.length < 2 || meta.corePrinciples.length > 6) {
    errors.push(`CHALLENGE_META.json "corePrinciples" must contain 2 to 6 items`);
  } else if (meta.corePrinciples.some((p) => typeof p !== "string" || /^TODO/i.test(p))) {
    errors.push(`CHALLENGE_META.json "corePrinciples" contains placeholder or invalid entries`);
  }

  if (!Array.isArray(meta.fromScratchPrimitives) || meta.fromScratchPrimitives.length < 1) {
    errors.push(`CHALLENGE_META.json "fromScratchPrimitives" must contain at least 1 item`);
  } else if (meta.fromScratchPrimitives.some((p) => typeof p !== "string" || /^TODO/i.test(p))) {
    errors.push(`CHALLENGE_META.json "fromScratchPrimitives" contains placeholder or invalid entries`);
  }

  if (!Array.isArray(meta.forbiddenShortcuts)) {
    errors.push(`CHALLENGE_META.json "forbiddenShortcuts" must be an array`);
  }

  if (!meta.entryPoints || typeof meta.entryPoints.test !== "string" || typeof meta.entryPoints.demo !== "string") {
    errors.push(`CHALLENGE_META.json "entryPoints" must define string "test" and "demo" commands`);
  }
}

function checkLocalMarkdownLinks(mdContent, mdName, challengeDir, errors) {
  // Match markdown links [text](target) excluding images and external URLs/anchors.
  const linkRegex = /(?<!!)\[[^\]]+\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let match;
  while ((match = linkRegex.exec(mdContent)) !== null) {
    const rawTarget = match[1].trim();
    if (
      rawTarget.startsWith("http://") ||
      rawTarget.startsWith("https://") ||
      rawTarget.startsWith("mailto:") ||
      rawTarget.startsWith("#")
    ) {
      continue;
    }
    const cleanRelPath = rawTarget.split("#")[0].split("?")[0];
    if (!cleanRelPath) continue;
    const resolved = path.resolve(challengeDir, cleanRelPath);
    if (!resolved.startsWith(challengeDir)) {
      errors.push(`${mdName} links outside the challenge directory: "${rawTarget}"`);
      continue;
    }
    if (!fs.existsSync(resolved)) {
      errors.push(`${mdName} references missing file "${rawTarget}"`);
    }
  }
}

function scanForDisallowedContent(challengeDir, errors) {
  const files = findFilesRecursive(challengeDir, (fullPath) => {
    const ext = path.extname(fullPath).toLowerCase();
    return [".md", ".js", ".mjs", ".cjs", ".ts", ".json", ".py", ".go", ".rs", ".java", ".txt"].includes(ext);
  });

  for (const fullPath of files) {
    const rel = path.relative(challengeDir, fullPath);
    const content = fs.readFileSync(fullPath, "utf8");

    for (const rule of NEWSLETTER_LEAK_PATTERNS) {
      if (rule.regex.test(content)) {
        errors.push(`${rel} contains disallowed newsletter/tracking text (${rule.label})`);
      }
    }

    for (const rule of UNREPLACED_TEMPLATE_PATTERNS) {
      if (rule.regex.test(content)) {
        errors.push(`${rel} contains unreplaced template content (${rule.label})`);
      }
    }
  }
}

function checkPackageAndDependencies(challengeDir, meta, errors) {
  const pkgPath = path.join(challengeDir, "package.json");
  if (!fs.existsSync(pkgPath)) {
    errors.push("Missing package.json");
    return null;
  }

  let pkg;
  try {
    pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
  } catch (err) {
    errors.push(`Invalid JSON in package.json: ${err.message}`);
    return null;
  }

  if (meta?.language === "JavaScript" && pkg.type !== "module") {
    errors.push('package.json must set "type": "module" for JavaScript ESM challenges');
  }

  if (!pkg.scripts?.test) {
    errors.push('package.json must define scripts.test');
  }

  if (!pkg.scripts?.demo) {
    errors.push('package.json must define scripts.demo');
  }

  const allDeps = {
    ...(pkg.dependencies ?? {}),
    ...(pkg.devDependencies ?? {}),
  };
  const depNames = Object.keys(allDeps);

  if (Array.isArray(meta?.forbiddenShortcuts)) {
    const forbiddenLower = new Set(meta.forbiddenShortcuts.map((s) => s.toLowerCase()));
    for (const dep of depNames) {
      if (forbiddenLower.has(dep.toLowerCase())) {
        errors.push(`package.json imports forbidden shortcut dependency "${dep}"`);
      }
    }
  }

  const runtimeDeps = Object.keys(pkg.dependencies ?? {});
  const allowedDeps = new Set(
    Array.isArray(meta?.allowedDependencies)
      ? meta.allowedDependencies.map((d) => String(d).toLowerCase())
      : [],
  );
  if (meta?.language === "JavaScript") {
    const unexpected = runtimeDeps.filter((d) => !allowedDeps.has(d.toLowerCase()));
    if (unexpected.length > 0) {
      errors.push(
        `JavaScript first-principles challenges should have zero runtime dependencies (found: ${unexpected.join(", ")})`,
      );
    }
  }

  return pkg;
}

function cleanChildTestEnv() {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return env;
}

function runJavaScriptChecks(challengeDir, { skipTests, skipDemo }, errors, notes) {
  const jsFiles = findFilesRecursive(challengeDir, (fullPath) => {
    const rel = path.relative(challengeDir, fullPath);
    if (!rel.startsWith("src") && !rel.startsWith("tests") && !rel.startsWith("demo")) {
      return false;
    }
    return fullPath.endsWith(".js") || fullPath.endsWith(".mjs");
  });

  // Syntax check all JS files first.
  for (const file of jsFiles) {
    const check = runCommand(process.execPath, ["--check", file], {
      cwd: challengeDir,
      timeoutMs: 15_000,
    });
    if (check.status !== 0) {
      const rel = path.relative(challengeDir, file);
      errors.push(`Syntax check failed for ${rel}:\n${(check.stderr || check.stdout).trim()}`);
    }
  }

  if (errors.length > 0) return;

  if (!skipTests) {
    const testFiles = findFilesRecursive(path.join(challengeDir, "tests"), (fullPath) =>
      /\.test\.(js|mjs)$/.test(fullPath),
    );
    if (testFiles.length === 0) {
      errors.push("No *.test.js or *.test.mjs files found inside tests/");
      return;
    }

    const relTestFiles = testFiles.map((f) => path.relative(challengeDir, f));
    const testRun = runCommand(process.execPath, ["--test", ...relTestFiles], {
      cwd: challengeDir,
      timeoutMs: 60_000,
      env: cleanChildTestEnv(),
    });
    if (testRun.timedOut) {
      errors.push("Automated test suite timed out after 60s (check for unclosed sockets/timers)");
    } else if (testRun.status !== 0) {
      errors.push(
        `Automated test suite failed (exit ${testRun.status}):\n${(testRun.stdout + "\n" + testRun.stderr).trim()}`,
      );
    } else {
      notes.push(`Tests passed (${relTestFiles.length} test file${relTestFiles.length === 1 ? "" : "s"})`);
    }
  }

  if (!skipDemo && !skipTests) {
    const demoFiles = findFilesRecursive(path.join(challengeDir, "demo"), (fullPath) =>
      /\.(js|mjs)$/.test(fullPath),
    );
    const mainDemo =
      demoFiles.find((f) => path.basename(f) === "demo.js" || path.basename(f) === "demo.mjs") ??
      demoFiles[0];
    if (!mainDemo) {
      errors.push("No runnable .js/.mjs demo file found inside demo/");
      return;
    }

    const demoRun = runCommand(process.execPath, [path.relative(challengeDir, mainDemo)], {
      cwd: challengeDir,
      timeoutMs: 25_000,
    });
    if (demoRun.timedOut) {
      errors.push("Demo script timed out after 25s (ensure demo closes servers/handles and exits cleanly)");
    } else if (demoRun.status !== 0) {
      errors.push(
        `Demo script failed (exit ${demoRun.status}):\n${(demoRun.stdout + "\n" + demoRun.stderr).trim()}`,
      );
    } else {
      notes.push(`Demo exited cleanly (${path.relative(challengeDir, mainDemo)})`);
    }
  }
}

function runCustomLanguageChecks(challengeDir, { skipTests, skipDemo }, errors, notes) {
  if (!skipTests) {
    const testRun = runCommand("npm", ["test"], {
      cwd: challengeDir,
      timeoutMs: 90_000,
      env: cleanChildTestEnv(),
    });
    if (testRun.timedOut) {
      errors.push("npm test timed out after 90s");
    } else if (testRun.status !== 0) {
      errors.push(
        `npm test failed (exit ${testRun.status}):\n${(testRun.stdout + "\n" + testRun.stderr).trim()}`,
      );
    } else {
      notes.push("npm test passed");
    }
  }

  if (!skipDemo && !skipTests) {
    const demoRun = runCommand("npm", ["run", "demo"], { cwd: challengeDir, timeoutMs: 30_000 });
    if (demoRun.timedOut) {
      errors.push("npm run demo timed out after 30s");
    } else if (demoRun.status !== 0) {
      errors.push(
        `npm run demo failed (exit ${demoRun.status}):\n${(demoRun.stdout + "\n" + demoRun.stderr).trim()}`,
      );
    } else {
      notes.push("npm run demo exited cleanly");
    }
  }
}

export function validateChallenge(challengeDir, options = {}) {
  const { skipTests = false, skipDemo = false } = options;
  const folderName = path.basename(challengeDir);
  const errors = [];
  const notes = [];

  if (!fs.existsSync(challengeDir) || !fs.statSync(challengeDir).isDirectory()) {
    return {
      ok: false,
      folder: folderName,
      meta: null,
      errors: [`Directory does not exist: ${challengeDir}`],
      notes,
    };
  }

  // 1. Required files and directories
  for (const relFile of ["README.md", "FIRST_PRINCIPLES.md", "CHALLENGE_META.json", "package.json"]) {
    if (!fs.existsSync(path.join(challengeDir, relFile))) {
      errors.push(`Missing required file: ${relFile}`);
    }
  }

  for (const relDir of ["src", "tests", "demo"]) {
    const full = path.join(challengeDir, relDir);
    if (!fs.existsSync(full) || !fs.statSync(full).isDirectory()) {
      errors.push(`Missing required directory: ${relDir}/`);
    } else {
      const files = findFilesRecursive(full);
      if (files.length === 0) {
        errors.push(`Directory ${relDir}/ must contain at least one file`);
      }
    }
  }

  // 2. Metadata validation
  let meta = null;
  const metaPath = path.join(challengeDir, "CHALLENGE_META.json");
  if (fs.existsSync(metaPath)) {
    try {
      meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
      validateMeta(meta, folderName, errors);
    } catch (err) {
      errors.push(`Invalid JSON in CHALLENGE_META.json: ${err.message}`);
    }
  }

  // 3. FIRST_PRINCIPLES.md depth, structure & link verification
  const fpPath = path.join(challengeDir, "FIRST_PRINCIPLES.md");
  if (fs.existsSync(fpPath)) {
    const fpContent = fs.readFileSync(fpPath, "utf8");
    if (fpContent.trim().length < 1200) {
      errors.push(
        `FIRST_PRINCIPLES.md is too short (${fpContent.trim().length} chars; minimum 1200 chars for a genuine deep dive)`,
      );
    }
    for (const sec of REQUIRED_FP_SECTIONS) {
      if (!sec.regex.test(fpContent)) {
        errors.push(`FIRST_PRINCIPLES.md missing ${sec.label}`);
      }
    }
    if (!/```mermaid\b/.test(fpContent)) {
      errors.push("FIRST_PRINCIPLES.md should include at least one ```mermaid architecture/flow diagram");
    }
    checkLocalMarkdownLinks(fpContent, "FIRST_PRINCIPLES.md", challengeDir, errors);
  }

  // 4. README.md link verification
  const readmePath = path.join(challengeDir, "README.md");
  if (fs.existsSync(readmePath)) {
    const readmeContent = fs.readFileSync(readmePath, "utf8");
    if (readmeContent.trim().length < 250) {
      errors.push("README.md is too short (minimum 250 chars)");
    }
    checkLocalMarkdownLinks(readmeContent, "README.md", challengeDir, errors);
  }

  // 5. Newsletter leaks & template placeholders across all challenge files
  scanForDisallowedContent(challengeDir, errors);

  // 6. package.json & forbidden shortcuts
  checkPackageAndDependencies(challengeDir, meta, errors);

  // 7. Syntax, tests & demo execution (only run if structural checks passed)
  if (errors.length === 0) {
    if (meta?.language === "JavaScript") {
      runJavaScriptChecks(challengeDir, { skipTests, skipDemo }, errors, notes);
    } else {
      runCustomLanguageChecks(challengeDir, { skipTests, skipDemo }, errors, notes);
    }
  }

  return {
    ok: errors.length === 0,
    folder: folderName,
    meta,
    errors,
    notes,
  };
}

function main() {
  const { positional, flags } = parseCliArgs(process.argv.slice(2));
  if (flags.help) {
    console.log(`Usage:
  node scripts/validate-challenge.mjs <challenges/NNN-slug> [--skip-tests] [--skip-demo]
  node scripts/validate-challenge.mjs --all [--skip-tests] [--skip-demo]`);
    process.exit(0);
  }

  const repoRoot = typeof flags.repo === "string" ? getRepoRoot(flags.repo) : getRepoRoot();
  const skipTests = Boolean(flags["skip-tests"]);
  const skipDemo = Boolean(flags["skip-demo"]);

  let targets = [];
  if (flags.all) {
    const dirs = listChallengeDirs(repoRoot);
    if (dirs.length === 0) {
      console.log("No challenges found in challenges/ yet. Nothing to validate.");
      process.exit(0);
    }
    targets = dirs.map((d) => d.dir);
  } else {
    if (positional.length === 0) {
      console.error("Error: specify a challenge path or pass --all");
      process.exit(1);
    }
    try {
      targets = positional.map((p) => resolveChallengePath(p, repoRoot));
    } catch (err) {
      console.error(`Error: ${err.message}`);
      process.exit(1);
    }
  }

  let hasFailures = false;
  for (const dir of targets) {
    const res = validateChallenge(dir, { skipTests, skipDemo });
    if (res.ok) {
      const summary = res.notes.length ? ` (${res.notes.join("; ")})` : "";
      console.log(`PASS  challenges/${res.folder}${summary}`);
    } else {
      hasFailures = true;
      console.error(`FAIL  challenges/${res.folder}`);
      for (const err of res.errors) {
        console.error(`  - ${err}`);
      }
    }
  }

  process.exit(hasFailures ? 1 : 0);
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main();
}
