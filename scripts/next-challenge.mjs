#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ALLOWED_LANGUAGES,
  getChallengesRoot,
  getRepoRoot,
  listChallengeDirs,
  loadChallengeMeta,
  padNumber,
  parseCliArgs,
  slugify,
  todayIsoDate,
} from "./lib/utils.mjs";

export function allocateNextChallenge({
  topic,
  customFolder,
  language = "JavaScript",
  repoRoot = getRepoRoot(),
  scaffold = false,
  allowDuplicate = false,
  date = todayIsoDate(),
}) {
  if (!ALLOWED_LANGUAGES.has(language)) {
    throw new Error(
      `Unsupported language "${language}". Allowed: ${[...ALLOWED_LANGUAGES].join(", ")}`,
    );
  }

  const existingDirs = listChallengeDirs(repoRoot);
  let maxNumber = 0;
  const existingSlugs = new Map();

  for (const { folder, dir } of existingDirs) {
    const prefixMatch = folder.match(/^(\d{3})-(.+)$/);
    if (prefixMatch) {
      const n = Number.parseInt(prefixMatch[1], 10);
      if (n > maxNumber) maxNumber = n;
      existingSlugs.set(prefixMatch[2], folder);
    }

    try {
      const meta = loadChallengeMeta(dir);
      if (meta && Number.isInteger(meta.number) && meta.number > maxNumber) {
        maxNumber = meta.number;
      }
      if (meta?.slug) {
        existingSlugs.set(meta.slug, folder);
      }
    } catch {
      // Ignore malformed metadata during allocation; validate-challenge catches it later.
    }
  }

  const nextNumber = maxNumber + 1;
  const padded = padNumber(nextNumber);

  let slug;
  let folder;
  if (customFolder) {
    const normalized = String(customFolder)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    if (!normalized) {
      throw new Error("--folder must contain alphanumeric characters.");
    }
    if (/^\d{3}-/.test(normalized)) {
      folder = normalized;
      slug = normalized.slice(4);
    } else {
      slug = normalized;
      folder = `${padded}-${slug}`;
    }
  } else {
    slug = slugify(topic || "");
    if (!slug) {
      throw new Error(
        'Provide a topic or slug, e.g. node scripts/next-challenge.mjs "WebSocket Server" --scaffold',
      );
    }
    folder = `${padded}-${slug}`;
  }

  if (!allowDuplicate && existingSlugs.has(slug)) {
    throw new Error(
      `Slug "${slug}" already exists in challenges/${existingSlugs.get(slug)}. Choose a distinct slug or pass --allow-duplicate.`,
    );
  }

  const challengesRoot = getChallengesRoot(repoRoot);
  const absolutePath = path.join(challengesRoot, folder);
  if (fs.existsSync(absolutePath)) {
    throw new Error(`Directory already exists: challenges/${folder}`);
  }

  const result = {
    number: nextNumber,
    padded,
    slug,
    folder,
    relativePath: path.posix.join("challenges", folder),
    absolutePath,
    date,
    language,
  };

  if (scaffold) {
    scaffoldChallengeDir(repoRoot, result);
  }

  return result;
}

function scaffoldChallengeDir(repoRoot, info) {
  const { absolutePath, number, padded, slug, folder, date, language } = info;
  fs.mkdirSync(path.join(absolutePath, "src"), { recursive: true });
  fs.mkdirSync(path.join(absolutePath, "tests"), { recursive: true });
  fs.mkdirSync(path.join(absolutePath, "demo"), { recursive: true });

  const pkg = {
    name: `challenge-${folder}`,
    version: "1.0.0",
    private: true,
    type: "module",
    description: `Challenge #${padded} (${slug}) built from first principles`,
    engines: {
      node: ">=18.0.0",
    },
    scripts: {
      test: "node --test tests/*.test.js",
      demo: "node demo/demo.js",
      start: "node src/index.js",
    },
  };
  fs.writeFileSync(
    path.join(absolutePath, "package.json"),
    `${JSON.stringify(pkg, null, 2)}\n`,
    "utf8",
  );

  const meta = {
    number,
    slug,
    folder,
    date,
    title: "TODO: Replace with challenge title",
    domain: "Networking",
    difficulty: "Intermediate",
    language,
    summary: "TODO: Replace with a one-sentence description of what was built from first principles.",
    corePrinciples: ["TODO-principle-1", "TODO-principle-2"],
    fromScratchPrimitives: ["TODO-primitive-1"],
    forbiddenShortcuts: [],
    entryPoints: {
      test: "npm test",
      demo: "npm run demo",
      start: "npm start",
    },
  };
  fs.writeFileSync(
    path.join(absolutePath, "CHALLENGE_META.json"),
    `${JSON.stringify(meta, null, 2)}\n`,
    "utf8",
  );

  const templatesDir = path.join(repoRoot, "templates");
  const readmeTplPath = path.join(templatesDir, "README.template.md");
  const fpTplPath = path.join(templatesDir, "FIRST_PRINCIPLES.template.md");

  if (fs.existsSync(readmeTplPath)) {
    const readmeTpl = fs
      .readFileSync(readmeTplPath, "utf8")
      .replaceAll("{{NUMBER}}", padded)
      .replaceAll("{{DATE}}", date)
      .replaceAll("{{LANGUAGE}}", language);
    fs.writeFileSync(path.join(absolutePath, "README.md"), readmeTpl, "utf8");
  }

  if (fs.existsSync(fpTplPath)) {
    const fpTpl = fs.readFileSync(fpTplPath, "utf8");
    fs.writeFileSync(path.join(absolutePath, "FIRST_PRINCIPLES.md"), fpTpl, "utf8");
  }
}

function main() {
  const { positional, flags } = parseCliArgs(process.argv.slice(2));
  if (flags.help) {
    console.log(`Usage:
  node scripts/next-challenge.mjs "<topic or slug>" [--scaffold] [--folder <name>] [--lang <JavaScript>] [--allow-duplicate] [--json]`);
    process.exit(0);
  }

  try {
    const info = allocateNextChallenge({
      topic: positional.join(" "),
      customFolder: typeof flags.folder === "string" ? flags.folder : undefined,
      language: typeof flags.lang === "string" ? flags.lang : "JavaScript",
      repoRoot: typeof flags.repo === "string" ? getRepoRoot(flags.repo) : getRepoRoot(),
      scaffold: Boolean(flags.scaffold),
      allowDuplicate: Boolean(flags["allow-duplicate"]),
    });

    if (flags.json) {
      console.log(JSON.stringify(info, null, 2));
    } else {
      console.log(`Allocated challenge #${info.padded}: ${info.relativePath}`);
      if (flags.scaffold) {
        console.log("Scaffold created: src/, tests/, demo/, package.json, CHALLENGE_META.json, README.md, FIRST_PRINCIPLES.md");
      }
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
