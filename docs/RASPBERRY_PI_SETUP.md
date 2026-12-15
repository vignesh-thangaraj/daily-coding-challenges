# Raspberry Pi `openbot` (OpenClaw) Setup Guide

This guide connects your existing `openbot` / OpenClaw agent running on your Raspberry Pi to `https://github.com/vignesh-thangaraj/daily-coding-challenges` so you can send daily coding challenges on demand and have it build, verify, and push them straight to `main`.

---

## Prerequisites on the Raspberry Pi

- **Node.js 18+** (`node -v`) — zero `npm install` needed; all repo scripts and default JavaScript challenges use pure Node.js ESM built-ins.
- **Git** configured with push access to `github.com/vignesh-thangaraj/daily-coding-challenges`.

---

## Step 1 — Clone the Repository on Your Raspberry Pi

SSH into your Raspberry Pi and clone the repo (using SSH is strongly recommended for unattended pushes):

```bash
git clone git@github.com:vignesh-thangaraj/daily-coding-challenges.git ~/daily-coding-challenges
cd ~/daily-coding-challenges
```

*(If you use HTTPS instead of SSH, configure a fine-grained GitHub Personal Access Token with **Contents: Read and write** on `daily-coding-challenges` and save it via `git config credential.helper store`.)*

Verify git identity and push permissions:

```bash
git config user.name "openbot"
git config user.email "openbot@local"   # or your GitHub noreply email
npm run test:scripts
```

---

## Step 2 — Install the `daily-coding-challenge` Skill in OpenClaw

Symlink the skill directory from the cloned repo into your OpenClaw skills directory so any future skill updates arrive automatically via `git pull`:

```bash
mkdir -p ~/.openclaw/skills
ln -sfn ~/daily-coding-challenges/skills/daily-coding-challenge ~/.openclaw/skills/daily-coding-challenge
```

*(If your OpenClaw setup loads skills from a workspace directory instead of `~/.openclaw/skills`, symlink it into `<your-openclaw-workspace>/skills/daily-coding-challenge`.)*

Optional: if you cloned the repo somewhere other than `~/daily-coding-challenges`, export `DAILY_CHALLENGES_REPO` in your OpenClaw service environment:

```bash
export DAILY_CHALLENGES_REPO="/path/to/daily-coding-challenges"
```

Restart or reload OpenClaw if it does not hot-reload new skills.

---

## Step 3 — Verify With Your First Challenge

Send a message to `openbot` — for example, paste a forwarded newsletter email or a plain prompt:

- **Forwarded newsletter example:**
  > Forwarded this email? Subscribe here for more ... Coding Challenge #150 - WebSocket Server — This challenge is to build your own WebSocket server — John Crickett
- **Direct topic example:**
  > Daily coding challenge: build a WebSocket server from first principles
- **Auto-pick example:**
  > Pick today's daily coding challenge from the curriculum and build it
- **Custom language override:**
  > Daily coding challenge: build an LSM-tree key-value store in Python

`openbot` will:
1. Strip any newsletter/promo clutter and derive the design from first principles.
2. Create `challenges/001-<slug>/` with modular `src/`, `tests/`, `demo/`, `FIRST_PRINCIPLES.md`, `README.md`, and `CHALLENGE_META.json`.
3. Run all tests locally and fix any failures until everything passes.
4. Update the root `README.md` Challenge Index, commit, and push directly to `main`.
5. Reply with the direct GitHub links to the folder and `FIRST_PRINCIPLES.md`.

---

## Troubleshooting

| Issue | Fix |
|---|---|
| `git push` prompts for password or fails on Pi | Switch remote to SSH (`git remote set-url origin git@github.com:vignesh-thangaraj/daily-coding-challenges.git`) and verify `ssh -T git@github.com` works as the user running OpenClaw. |
| `node --test` fails on an old Node version | Upgrade Raspberry Pi Node.js to Node 18+ or Node 20 LTS (`nvm install 20` or NodeSource ARM64 package). |
| Skill is not picked up by OpenClaw | Confirm `~/.openclaw/skills/daily-coding-challenge/SKILL.md` exists (`ls -la ~/.openclaw/skills/daily-coding-challenge/`) and restart OpenClaw. |
| Want to test a challenge push locally without pushing to GitHub | Run `node scripts/publish-challenge.mjs challenges/001-<slug> --no-push`. |
