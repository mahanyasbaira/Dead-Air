#!/usr/bin/env node
// Renders deck scenes from presentation/hindsight.html as PNG sequences for the Remotion edit.
//
//   node video/scripts/deck-frames.mjs <scene> [<scene> ...] [options]
//   node video/scripts/deck-frames.mjs --all
//   node video/scripts/deck-frames.mjs --list
//
// Options
//   --beats 0,1,2      beats to render, 0-based, in order (default: every beat of the scene)
//   --holds 1,0,2      seconds to hold after each rendered beat's animation (default: the deck's own hold, 3 if unset)
//   --size 1920x1080   viewport; 1080x1920 renders the vertical cut (default 1920x1080)
//   --fps 30           frames per second (default 30)
//   --out <dir>        output root (default video/public/deck, or video/public/deck/vertical for a portrait size)
//
// For each beat b the script renders t = 0, 1/fps, 2/fps ... up to dur + hold of that beat, each frame exactly
// what hindsight.html?seek=<scene>,<b>,<t> shows. Frames are written as <out>/<scene>/00000.png onward, with
// <out>/<scene>/frames.json listing where each beat starts. Same deck, same arguments: same PNGs.
//
// Playwright comes from video/node_modules (declared in video/package.json).
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import vm from "node:vm";
import { chromium } from "playwright";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../..");
const deckJs = join(repo, "presentation/hindsight.deck.js");
const deckHtml = join(repo, "presentation/hindsight.html");

function fail(msg) { console.error(`deck-frames: ${msg}`); process.exit(2); }

const args = process.argv.slice(2);
const opt = { beats: null, holds: null, size: "1920x1080", fps: 30, out: null, all: false, list: false };
const sceneIds = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i], v = () => (i + 1 < args.length ? args[++i] : fail(`${a} needs a value`));
  if (a === "--beats") opt.beats = v().split(",").map(Number);
  else if (a === "--holds") opt.holds = v().split(",").map(Number);
  else if (a === "--size") opt.size = v();
  else if (a === "--fps") opt.fps = Number(v());
  else if (a === "--out") opt.out = resolve(v());
  else if (a === "--all") opt.all = true;
  else if (a === "--list") opt.list = true;
  else if (a.startsWith("--")) fail(`unknown option ${a}`);
  else sceneIds.push(a);
}

// Read the scene list the same way the deck build does: run the deck script with no browser.
const sandbox = { window: {}, CinematicDeck: { ease: {}, clamp: () => 0, mix: () => 0, damp: () => 0 } };
vm.runInNewContext(readFileSync(deckJs, "utf8"), sandbox, { filename: deckJs });
const scenes = sandbox.window.DECK.scenes;
const byId = new Map(scenes.map((s) => [s.id, s]));

if (opt.list) {
  for (const s of scenes) {
    const total = s.beats.reduce((n, b) => n + b.dur + (b.hold ?? 3), 0);
    console.log(`${s.id.padEnd(8)} ${s.beats.map((b, i) => `${i}:${b.dur}+${b.hold ?? 3}s`).join("  ")}   = ${total}s`);
  }
  process.exit(0);
}

const m = /^(\d+)x(\d+)$/.exec(opt.size);
if (!m) fail(`--size must look like 1920x1080, got ${opt.size}`);
const [width, height] = [Number(m[1]), Number(m[2])];
if (!(opt.fps > 0)) fail("--fps must be positive");
const ids = opt.all ? scenes.map((s) => s.id) : sceneIds;
if (!ids.length) fail("name a scene, or pass --all or --list");
for (const id of ids) if (!byId.has(id)) fail(`no scene "${id}"; scenes: ${scenes.map((s) => s.id).join(", ")}`);
if (ids.length > 1 && (opt.beats || opt.holds)) fail("--beats and --holds apply to one scene at a time");
const outRoot = opt.out ?? join(repo, "video/public/deck", height > width ? "vertical" : "");

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: "no-preference" });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));

  for (const id of ids) {
    const def = byId.get(id);
    const beats = opt.beats ?? def.beats.map((_, i) => i);
    for (const b of beats) if (!(b >= 0 && b < def.beats.length)) fail(`scene "${id}" has beats 0-${def.beats.length - 1}, not ${b}`);
    if (opt.holds && opt.holds.length !== beats.length) fail("--holds needs one value per rendered beat");

    const dir = join(outRoot, id);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });

    // Open the deck at the scene's first frame through the URL, exactly as a still would be taken.
    const url = `${pathToFileURL(deckHtml).href}?seek=${id},${beats[0]},0`;
    await page.goto(url);
    await page.waitForFunction(() => window.ready === true && document.fonts.status === "loaded");

    const manifest = { scene: id, width, height, fps: opt.fps, beats: [], frames: 0 };
    let frame = 0;
    for (const [j, b] of beats.entries()) {
      const d = def.beats[b];
      const hold = opt.holds ? opt.holds[j] : d.hold ?? 3;
      const n = Math.round((d.dur + hold) * opt.fps);
      manifest.beats.push({ beat: b, dur: d.dur, hold, startFrame: frame, frames: n });
      for (let f = 0; f < n; f++) {
        const t = f / opt.fps;
        // the same call ?seek=<scene>,<beat>,<seconds> makes when the page loads
        await page.evaluate(([s, bb, tt]) => window.__deck.seek(s, bb, tt), [id, b, t]);
        await page.screenshot({ path: join(dir, String(frame).padStart(5, "0") + ".png"), type: "png" });
        frame++;
      }
    }
    manifest.frames = frame;
    writeFileSync(join(dir, "frames.json"), JSON.stringify(manifest, null, 2) + "\n");
    console.log(`${id}: ${frame} frames (${(frame / opt.fps).toFixed(2)} s) at ${width}x${height} -> ${dir}`);
  }
  if (errors.length) fail(`page errors:\n${errors.join("\n")}`);
} finally {
  await browser.close();
}
