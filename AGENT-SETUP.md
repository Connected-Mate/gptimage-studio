# GPT Image Studio — setup instructions for coding agents

> You are a coding agent (Claude Code, Codex, Cursor, Gemini CLI, Copilot, Windsurf…).
> A person pasted a prompt asking you to install GPT Image Studio. Follow these steps in order.
> The person may not be technical: speak plainly, ask only what is strictly needed,
> and **ask before any sensitive action** (password prompt, admin rights, deleting or overwriting files,
> sending data anywhere). Never print, log or store secrets: never show the contents of
> `~/.codex/auth.json` or `~/.gptimage/auth.json`, never ask for a password.

## 0. What GPT Image Studio is

GPT Image Studio is a local image studio that runs on the person's computer (macOS, Windows or Linux, it is a Node.js app) and draws with **GPT Image** on their **ChatGPT subscription**: no API key, no graphics card. It has a prompt bar, a gallery with search and favourites, up to 6 reference images, a whiteboard, favourites downloaded as one `.zip`, a sticker sheet exported as a print-ready PDF, and it gets back images if the app stops in the middle of a run. Each image is a short brief handed to the local **Codex CLI** (`codex exec`), signed in with the person's ChatGPT account.

What it changes on the machine:
- one folder with the code (the `git clone`), plus its `node_modules/` and a built `dist/` (about 300 packages, made by `npm install` and the first `npm start`);
- its own data in `data/` inside that folder (gallery list, prompts, whiteboards);
- the images, saved in `~/Pictures/HEISS/gptimage/` (folder created on first image);
- if the companion **gptimage** is already set up (`~/.gptimage/` exists), the studio adds one line per image to `~/.gptimage/history.jsonl` and shows images made from Claude Code in its gallery. Without that folder it writes nothing outside its own folders.

Nothing is installed system-wide, no service starts at login, no admin rights are needed.

Honesty note, to tell the person: this is an **unofficial** project, **not affiliated with OpenAI**. "Sign in with ChatGPT" is meant for Codex; the studio uses it through Codex for **personal, local use**, and the **rate limits of the person's ChatGPT plan** apply (heavy use can hit them).

## A. Start from where you are

Before installing anything, look at what is already here.

1. **Is there already a copy of the studio?** Look in the folder you are working in, and one level below it, for a `package.json` whose `name` is `gptimage-studio`:
   ```sh
   find . -maxdepth 2 -name package.json -not -path "*/node_modules/*" -exec grep -l '"name": *"gptimage-studio"' {} + 2>/dev/null
   ```
   It prints the path of each copy (e.g. `./gptimage-studio/package.json`), or nothing. Also check the default place: `ls ~/gptimage-studio/package.json 2>/dev/null`.
   - **Found one:** that is the person's studio. **Do not change its code** (no edits, no `git reset`, no new branch). Go to step 1 (prerequisites), then, in that folder, run `npm install --no-audit --no-fund` only if `node_modules/` is missing or `npm start` complains about a package, then go to step 4 and start it. If it is a git checkout and the person wants the latest version, ask first, then `git pull --ff-only` (refuse to merge over their local edits; tell them instead).
   - **Found nothing:** say so in one sentence ("I don't see GPT Image Studio in this folder.") and **offer** to install it, proposing a folder (default: `~/gptimage-studio`). Install only once the person agrees on the folder.
2. **Is the companion gptimage there?** Check `ls -d ~/.gptimage 2>/dev/null`. If it exists, tell the person the studio will share its image history with it (images made from Claude Code show up in the studio, and the other way round). **Do not install gptimage** unless the person asks for it; the studio works alone.
3. **Is a studio already running?** `curl -s http://localhost:8799/api/ping` — an answer `{"ok":true,"app":"heiss-ui",…}` means one is already up: show that one to the person instead of starting a second.

## 1. Check prerequisites

| What | Check | Expected |
|---|---|---|
| Node.js 20.9 or newer (22 LTS recommended) | `node -v` | `v20.9.0` or higher, e.g. `v22.23.4` |
| npm (comes with Node) | `npm -v` | any version number |
| git | `git --version` | `git version 2.x` |
| Codex CLI installed | `codex --version` | `codex-cli 0.x.y` |
| Codex signed in with ChatGPT | `codex login status` | `Logged in using ChatGPT` |

If something is missing, explain it in one sentence and offer to install it (ask first):
- **Node.js**: from https://nodejs.org (LTS installer), or `brew install node` on a Mac with Homebrew.
- **git**: on macOS `xcode-select --install` (a system window appears: tell the person), or https://git-scm.com.
- **Codex CLI**: `npm install -g @openai/codex` (or `brew install --cask codex` on macOS). See https://github.com/openai/codex.
- **Not signed in** (`codex login status` says anything other than `Logged in using ChatGPT`): run `codex login` and tell the person: "Your browser is opening: sign in with your ChatGPT account, then come back." Wait for the command to finish, then check `codex login status` again. **The person signs in themself in their browser.** Never ask for, type or store their password. A Codex sign-in with an API key also makes the studio start, but the point of the studio is the ChatGPT subscription: prefer "Sign in with ChatGPT".

## 2. Install

Only after the person agreed on the folder (default `~/gptimage-studio`):

```sh
git clone https://github.com/Connected-Mate/gptimage-studio ~/gptimage-studio
cd ~/gptimage-studio
npm install --no-audit --no-fund
```

Idempotent: if the folder already holds the studio (step A), skip the clone and do not touch its code; running `npm install` twice is harmless. If the folder exists but is something else, stop and ask for another folder; never overwrite it.

`npm install` takes about 15 seconds on a recent Mac (282 packages). The first `npm start` also builds the web app once (about 20–30 seconds, it prints "No built app in dist/ yet. Building it once..."); later starts are instant.

## 3. Configure

Nothing to configure: the studio uses the Codex sign-in and saves to `~/Pictures/HEISS/gptimage`. Do not create a `.env` (the `.env.example` in the repo is for the original ComfyUI engine; its `PORT=8787` would move the studio off its usual address).

Optional, only if the person needs it, as environment variables on the start command (or lines in a `.env` in the folder):
- `PORT=8800` — another port (default 8799). If the port is taken by another program, the studio takes the next free one by itself (8800, 8801…) and prints the address.
- `HEISS_NO_BROWSER=1` (or `npm start -- --no-browser`) — do not open the browser at start. Use it when **you** start the studio for a check; leave it off for the person's everyday use.
- `COMFY_OUTPUT_DIR=/some/folder` — save images under `/some/folder/gptimage/` instead of `~/Pictures/HEISS/gptimage/`.

## 4. Prove it works

1. **Start it** in the studio folder, in the background, without opening a browser yet:
   ```sh
   cd ~/gptimage-studio
   HEISS_NO_BROWSER=1 npm start
   ```
   When ready it prints a banner with `local studio for GPT Image`, `➜  Open      http://localhost:8799` and `➜  Images    ChatGPT subscription, through Codex`. Use the address it prints (the port can differ, see step 3).
2. **Check it answers** (both must succeed):
   ```sh
   curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8799/          # → 200
   curl -s http://localhost:8799/api/comfy/status
   # → {"connected":true,"engine":"gptimage",…,"device":"ChatGPT subscription"}
   ```
   `"connected":false` with `"Signed out of ChatGPT: run codex login"` means Codex is not signed in: go back to step 1.
3. **Make one test image** (uses a little of the person's plan; ask first if they are watching their limits). Either the person types a prompt in the studio, or you do it through the API. State-changing calls need JSON plus the `X-HEISS` header:
   ```sh
   curl -s -X POST http://localhost:8799/api/generate \
     -H 'Content-Type: application/json' -H 'X-HEISS: 1' \
     -d '{"kind":"image","prompt":"a small red paper boat on blue water, flat illustration","width":1024,"height":1024,"count":1}'
   # → {"jobId":"<id>","items":[{…"status":"pending"…}],…}
   ```
   Then poll `curl -s http://localhost:8799/api/jobs/<id>` every 5 seconds until `"status":"done"` (about 30–60 seconds; `"error"` carries the reason). The answer's `outputs[0].url` is the image (`/comfy/view?filename=…&subfolder=gptimage&type=output`), and the PNG is in `~/Pictures/HEISS/gptimage/`. It also appears in the gallery (`GET /api/gallery`). Look at the file yourself before saying it works.
4. **Show it to the person**: open `http://localhost:8799` in their browser (`open` on macOS, `start` on Windows, `xdg-open` on Linux). The test image is at the top of the gallery.
5. **Report in one or two plain sentences**, e.g.: "GPT Image Studio is installed in ~/gptimage-studio and open at http://localhost:8799; your images are saved in Pictures › HEISS › gptimage. To start it again later: `npm start` in that folder; to remove it, delete the folder." Add the honesty note from step 0.

Leave the studio running for the person if they want to use it now; otherwise stop it (step 5, first point).

## 5. Uninstall

1. **Stop the studio**: Ctrl+C in its terminal, or stop the process you started (`npm start` runs `node … scripts/start.mjs`, which runs `server/index.js`; stop the launcher and the server). Check the port is free: `lsof -iTCP:8799 -sTCP:LISTEN` prints nothing.
2. **Remove the folder** (ask first; it holds the gallery data in `data/`): `rm -rf ~/gptimage-studio` (or move it to the Trash).
3. **The images** in `~/Pictures/HEISS/gptimage/` are the person's: ask whether to keep them. Delete only on a clear yes.
4. **Leave alone**: the Codex CLI and its sign-in (`~/.codex/`), Node.js, git, and the companion's `~/.gptimage/` folder — other tools use them. Remove them only if the person asks, each separately.

## Troubleshooting

| Message or symptom | Cause | Fix |
|---|---|---|
| `HEISS UI needs Node.js 20.9 or newer (22 LTS recommended); this is …` | Node too old | Install Node 22 LTS from https://nodejs.org, then `npm start` again. |
| `HEISS UI is already running: http://localhost:8799` (exit code 78) | A studio already runs on that port | Nothing to fix: open that address. Do not start a second copy. |
| `Port 8799 is in use, so HEISS UI is on 8800 this time.` | Another program holds 8799 | Fine: use the address it printed. |
| `Ports 8799 to 8808 are all in use. Set another PORT in .env.` | Ten ports busy | Start with `PORT=9100 npm start` (any free port). |
| `/api/comfy/status` says `"Signed out of ChatGPT: run codex login"`, or a generation answers `Sign in to ChatGPT first: run \`codex login\` in a terminal, then try again.` | Codex not signed in | `codex login`, the person signs in in their browser, check `codex login status`, then try again (no restart needed). |
| `codex: command not found` | Codex CLI not installed | `npm install -g @openai/codex`, then `codex login`. |
| A job ends with `"status":"error"` mentioning a limit or usage | The ChatGPT plan's rate limit | Wait and try later; fewer images at once. |
| `GPT Image makes pictures only.` | A video was asked | The GPT Image engine makes images only. |
| Studio starts at a different port than 8799 | A `.env` in the folder sets `PORT` (e.g. copied from `.env.example`) | Remove that `PORT=` line, or use the printed address. |
| The page opens but looks out of date after an update | Old build | `npm start` rebuilds by itself when the sources changed; if not, `npm run build`. |
