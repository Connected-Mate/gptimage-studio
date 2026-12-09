# GPT Image Studio

A local image studio that runs on your computer and draws with **GPT Image**, on your **ChatGPT subscription**. No API key, no graphics card, nothing to configure.

![GPT Image Studio](docs/screenshot.png)

## What you get

- **Gallery** of everything you make, with search and favourites.
- **Reference images**: drop up to 6 images (from your files or from the gallery) into the prompt bar to edit, combine or take inspiration from them.
- **Whiteboard**: place images on a canvas, link them to a text bubble, generate, then keep editing from there.
- **Nothing gets lost**: if the app stops during a generation, the image comes back to the gallery on its own.
- **Favourites in one go**: filter on "Favorites", then "Download", to get every liked image in a `.zip`.
- **Sticker sheet**: lay images out on a printable PDF sheet.
- **Take it up again**: each image keeps its prompt and its reference images, so you can start from it later.
- **Preset prompts** in the prompt bar to get started.

> **Grey area, by design.** "Sign in with ChatGPT" is officially meant for Codex. GPT Image Studio reuses that sign-in through the Codex CLI to reach GPT Image. It works, but it is *not* an officially sanctioned API. Keep usage personal and local. Heavy use can hit your plan's rate limits (429) or, worst case, lead to account restrictions. You accept that risk by using this. This is an unofficial project, not affiliated with or endorsed by OpenAI.

## How it works

Each image is a short brief sent to a local **Codex** agent (`codex exec`). The agent draws with its built-in image tool, on the ChatGPT account you are signed in with. The studio picks up the image, crops it to the size you asked for and stores it in `~/Pictures/HEISS/gptimage`.

## Getting started

You need [Node.js](https://nodejs.org) 20.9 or newer, and [Codex](https://github.com/openai/codex) signed in to your ChatGPT account:

```sh
codex login
npm install
npm start        # opens the studio at http://localhost:8799
```

To develop: `npm run dev` (Vite on 5173 + server on 8799), then `npm test`.

## Works with gptimage

[gptimage](https://github.com/Connected-Mate/gptimage) is a companion project: an MCP server, a skill and a CLI that let Claude Code make images through the same ChatGPT sign-in. Each one works without the other.

When the folder `~/.gptimage/` exists (you can point elsewhere with `GPTIMAGE_HOME`), both apps add to the shared `history.jsonl` file: one JSON line per image, with `v`, `ts`, `source` (`"gptimage"` or `"studio"`), `prompt`, `path`, `size` and `references`. The studio then shows the images made from Claude Code under a **From Claude Code** filter in the gallery. On its own, the studio creates nothing outside its own folders.

## Where it comes from

GPT Image Studio is a fork of [HEISS UI](https://github.com/tristmeister/HEISS-UI) by Leander de Buhr, which is itself a fork of [J-AI Studio](https://github.com/jasperdevs/J-AI-Studio) by [Jasper](https://github.com/jasperdevs). Both are under the MIT license. See [CREDITS.md](./CREDITS.md).

**Kept from HEISS UI:** the interface, the gallery, Hidden, the references manager, the upscaler and the updater. The ComfyUI engine is still there (`npm run dev:comfy`, `npm run start:comfy`), but this studio is built for GPT Image.

**Changed or added here:**

- the GPT Image engine, through Codex, replaces ComfyUI as the default;
- the whiteboard;
- recovery of images when the app stops mid-run;
- the favourites `.zip`;
- the sticker sheet PDF;
- each image keeps its prompt and reference images, so it can be taken up again;
- preset prompts in the prompt bar;
- the link with gptimage.

Updates follow the releases of **this** repository only ([releases](https://github.com/Connected-Mate/gptimage-studio/releases)), never those of HEISS UI.

The original README is kept in [docs/HEISS-UI-README.md](./docs/HEISS-UI-README.md). License: [MIT](./LICENSE).

## En français

GPT Image Studio est un studio d'images qui tourne sur ton ordinateur et dessine avec GPT Image, sur ton abonnement ChatGPT, sans clé d'API.
Chaque image passe par Codex, connecté à ton compte ChatGPT : c'est une zone grise, à garder pour un usage personnel.
Tu y trouves une galerie, les images de référence, un tableau blanc, l'export des favoris en `.zip` et une planche de stickers en PDF.
Pour démarrer : `codex login`, `npm install`, puis `npm start`, et le studio s'ouvre sur http://localhost:8799.
Avec [gptimage](https://github.com/Connected-Mate/gptimage), les images faites depuis Claude Code apparaissent aussi dans la galerie.
Le projet vient de HEISS UI (Leander de Buhr), lui-même basé sur J-AI Studio (Jasper), sous licence MIT.
