import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

// The link with gptimage (gptimage-link.js): a shared, append-only history.jsonl
// in ~/.gptimage (GPTIMAGE_HOME here). Each side lives without the other.
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "heiss-gptlink-"));
const codexHome = path.join(temporary, "codex");
const outputDir = path.join(temporary, "output");
const home = path.join(temporary, "gptimage-home");
fs.mkdirSync(codexHome, { recursive: true });
fs.mkdirSync(outputDir, { recursive: true });
const sharp = (await import("sharp")).default;
const png = await sharp({ create: { width: 64, height: 48, channels: 3, background: { r: 200, g: 80, b: 20 } } }).png().toBuffer();
const fakeCodex = path.join(temporary, "fake-codex.mjs");
fs.writeFileSync(fakeCodex, `#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
process.stdin.on("data", () => {});
process.stdin.on("end", () => {
  const id = "thread-" + process.pid + "-" + Date.now();
  console.log(JSON.stringify({ type: "thread.started", thread_id: id }));
  const dir = path.join(${JSON.stringify(codexHome)}, "generated_images", id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "exec-1.png"), Buffer.from(${JSON.stringify(png.toString("base64"))}, "base64"));
  console.log(JSON.stringify({ type: "turn.completed" }));
});
`, { mode: 0o755 });
fs.writeFileSync(path.join(codexHome, "auth.json"), JSON.stringify({ tokens: { present: true } }));

process.env.HEISS_ENGINE = "gptimage";
// Windows starts the fake through a .cmd shim, like the real codex install.
const fakeCodexCmd = path.join(temporary, "fake-codex.cmd");
if (process.platform === "win32") fs.writeFileSync(fakeCodexCmd, `@"${process.execPath}" "${fakeCodex}" %*\r\n`);
process.env.HEISS_CODEX_BIN = process.platform === "win32" ? fakeCodexCmd : fakeCodex;
process.env.CODEX_HOME = codexHome;
process.env.COMFY_OUTPUT_DIR = outputDir;
process.env.HEISS_DATA_DIR = path.join(temporary, "data");
process.env.GPTIMAGE_HOME = home;

const link = await import("./gptimage-link.js");
const { runGptJob } = await import("./jobs.js");
const store = await import("./gallery-store.js");
const { saveUploadedReference, listReferenceAssets, readUploadedReference } = await import("./reference-assets.js");
const historyFile = path.join(home, "history.jsonl");
const lines = () => fs.readFileSync(historyFile, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));

test.after(() => {
  try { fs.rmSync(temporary, { recursive: true, force: true }); } catch { /* temp */ }
});

test("a studio alone writes nothing outside its own folders", async () => {
  assert.equal(link.gptimageLinked(), false);
  await runGptJob("job-alone", { kind: "image", prompt: "A lone heron", count: 1, width: 64, height: 48 }, []);
  assert.equal(fs.existsSync(home), false);
  assert.ok(store.gallery.some((item) => item.jobId === "job-alone" && item.status === "done"));
  assert.equal(await link.importGptimageHistory(), 0);
});

test("with gptimage set up, each finished image adds one studio line, references as kept copies", async () => {
  fs.mkdirSync(home, { recursive: true });
  const kept = await saveUploadedReference({ buffer: png, name: "fox.png" }, { source: "run" });
  // Kept copies are the run's own: they never join the uploads shelf.
  assert.equal(listReferenceAssets({ headers: {} }, { source: "upload" }).items.length, 0);
  await runGptJob("job-linked", { kind: "image", prompt: "A red fox", count: 2, width: 64, height: 48, referenceAssets: [{ slot: "reference", assetId: kept.id, name: "fox.png" }] }, [{ buffer: png, mime: "image/png", name: "fox.png" }]);
  const written = lines();
  assert.equal(written.length, 2);
  for (const entry of written) {
    assert.deepEqual(Object.keys(entry), ["v", "ts", "source", "prompt", "path", "size", "references"]);
    assert.equal(entry.v, 1);
    assert.equal(entry.source, "studio");
    assert.equal(entry.prompt, "A red fox");
    assert.equal(entry.size, "64x48");
    assert.ok(path.isAbsolute(entry.path) && fs.existsSync(entry.path));
    assert.deepEqual(entry.references, [readUploadedReference(kept.id).file]);
  }
  // Studio lines are never brought back into the studio.
  assert.equal(await link.importGptimageHistory(), 0);
});

test("a Hidden run never reaches the shared history", async () => {
  const before = lines().length;
  // storeHiddenOutputs needs an open Hidden; whatever happens there, nothing is appended.
  await runGptJob("job-hidden", { kind: "image", prompt: "Secret", count: 1, width: 64, height: 48, privateVault: true }, []).catch(() => null);
  assert.equal(lines().length, before);
});

test("malformed lines are skipped", () => {
  const entries = link.parseHistory([
    "not json",
    JSON.stringify({ v: 1, source: "gptimage", prompt: "x", path: "relative.png" }),
    JSON.stringify({ v: 1, source: "other", prompt: "x", path: "/a.png" }),
    "{\"v\":1,\"source\":\"gptimage\"",
    JSON.stringify({ v: 1, ts: "2026-12-09T10:00:00.000Z", source: "gptimage", prompt: "ok", path: "/a.png", size: "1024x1024", references: ["/r.png", "rel.png", 3] })
  ].join("\n"));
  assert.equal(entries.length, 1);
  assert.deepEqual(entries[0].references, ["/r.png"]);
});

test("images made from Claude Code join the gallery as copies, once, missing ones skipped", async () => {
  const project = path.join(temporary, "project");
  fs.mkdirSync(project, { recursive: true });
  const original = path.join(project, "boat.png");
  const reference = path.join(project, "ref.png");
  fs.writeFileSync(original, png);
  fs.writeFileSync(reference, png);
  const ts = "2026-12-09T12:00:00.000Z";
  fs.appendFileSync(historyFile, link.historyLine({ source: "gptimage", prompt: "A paper boat", file: original, width: 64, height: 48, references: [reference, path.join(project, "gone-ref.png")], ts }));
  fs.appendFileSync(historyFile, link.historyLine({ source: "gptimage", prompt: "Gone", file: path.join(project, "gone.png"), ts }));
  fs.appendFileSync(historyFile, "garbage line\n");
  assert.equal(await link.importGptimageHistory(), 1);
  const item = store.gallery.find((entry) => entry.origin === "gptimage");
  assert.ok(item);
  assert.equal(item.prompt, "A paper boat");
  assert.equal(item.model, "gpt-image");
  assert.equal(item.settings.referenceAssets.length, 1);
  assert.ok(readUploadedReference(item.settings.referenceAssets[0].assetId));
  // The original stays where it was; the gallery holds its own copy.
  assert.ok(fs.existsSync(original));
  assert.ok(fs.existsSync(path.join(outputDir, "gptimage", item.outputName)));
  // Once only.
  assert.equal(await link.importGptimageHistory(), 0);
  // The "From Claude Code" filter keeps only these.
  const filter = store.galleryFilter({ origin: "gptimage" });
  const done = store.gallery.filter((entry) => entry.status === "done");
  assert.deepEqual(done.filter(filter).map((entry) => entry.prompt), ["A paper boat"]);
  assert.ok(done.length > 1);
  // The history is only ever appended to.
  assert.equal(fs.readFileSync(historyFile, "utf8").split("\n").filter(Boolean).length, 5);
});
