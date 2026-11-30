#!/usr/bin/env node
// Inspection stills of every deck scene through hindsight.html?seek=<scene>,<beat>,<seconds>.
// For each beat: halfway through its animation, and the settled frame at the end of it.
//
//   node video/scripts/deck-stills.mjs [--size 1920x1080] [--out video/out/deck-stills]
//
// Writes <out>/<width>x<height>/<scene>-b<beat>-<mid|end>.png. Not for the edit; use deck-frames.mjs for that.
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import vm from "node:vm";
import { chromium } from "playwright";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../..");
const deckJs = join(repo, "presentation/hindsight.deck.js");
const deckHtml = join(repo, "presentation/hindsight.html");

const args = process.argv.slice(2);
const get = (name, dflt) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? args[i + 1] : dflt; };
const size = get("--size", "1920x1080");
const m = /^(\d+)x(\d+)$/.exec(size);
if (!m) { console.error(`deck-stills: --size must look like 1920x1080, got ${size}`); process.exit(2); }
const [width, height] = [Number(m[1]), Number(m[2])];
const out = join(resolve(get("--out", join(repo, "video/out/deck-stills"))), size);
mkdirSync(out, { recursive: true });

const sandbox = { window: {}, CinematicDeck: { ease: {}, clamp: () => 0, mix: () => 0, damp: () => 0 } };
vm.runInNewContext(readFileSync(deckJs, "utf8"), sandbox, { filename: deckJs });
const scenes = sandbox.window.DECK.scenes;

const browser = await chromium.launch();
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => errors.push(String(e)));
  for (const s of scenes) {
    for (const [b, d] of s.beats.entries()) {
      for (const [tag, t] of [["mid", d.dur / 2], ["end", d.dur]]) {
        await page.goto(`${pathToFileURL(deckHtml).href}?seek=${s.id},${b},${t}`);
        await page.waitForFunction(() => window.ready === true && document.fonts.status === "loaded");
        const file = join(out, `${s.id}-b${b}-${tag}.png`);
        await page.screenshot({ path: file, type: "png" });
        console.log(file);
      }
    }
  }
} finally {
  await browser.close();
}
if (errors.length) { console.error(`deck-stills: page errors:\n${errors.join("\n")}`); process.exit(1); }
