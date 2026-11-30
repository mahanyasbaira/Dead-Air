#!/usr/bin/env node
// Builds one self-contained HTML deck: shell + runtime + deck script + fonts as data URIs.
// Usage: node build.mjs <deck.js> <out.html>
// deck.js must assign `window.DECK = { title, theme, scenes, transitions?, fontFiles? }`
// and may reference fonts as fontFiles: [{ family, weight, style, path }] (paths relative to deck.js).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve, extname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const [deckPath, outPath] = process.argv.slice(2);
if (!deckPath || !outPath) {
  console.error("usage: node build.mjs <deck.js> <out.html>");
  process.exit(2);
}
const here = dirname(fileURLToPath(import.meta.url));
const shell = readFileSync(resolve(here, "../assets/shell.html"), "utf8");
const runtime = readFileSync(resolve(here, "../assets/runtime.js"), "utf8");
const deckSrc = readFileSync(deckPath, "utf8");

// Read only the static config (title, theme, fonts) without a browser.
const sandbox = { window: {}, CinematicDeck: { ease: {}, clamp: () => 0, mix: () => 0, damp: () => 0 } };
vm.runInNewContext(deckSrc, sandbox, { filename: deckPath });
const D = sandbox.window.DECK;
if (!D || !Array.isArray(D.scenes) || !D.scenes.length) throw new Error("deck.js must set window.DECK with scenes");

const ids = new Set();
for (const s of D.scenes) {
  if (!/^[a-z][a-z0-9]*$/.test(s.id)) throw new Error(`scene id "${s.id}" must be lowercase letters and digits`);
  if (ids.has(s.id)) throw new Error(`duplicate scene id "${s.id}"`);
  ids.add(s.id);
  if (!s.beats?.length) throw new Error(`scene "${s.id}" has no beats`);
  if ((s.notes || []).length !== s.beats.length) console.warn(`warn: scene "${s.id}" has ${s.beats.length} beats but ${(s.notes || []).length} notes`);
}

const mime = { ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".otf": "font/otf" };
const fonts = (D.fontFiles || []).map((f) => {
  const p = resolve(dirname(deckPath), f.path);
  const data = readFileSync(p).toString("base64");
  const fmt = { ".woff2": "woff2", ".woff": "woff", ".ttf": "truetype", ".otf": "opentype" }[extname(p)];
  return `@font-face{font-family:"${f.family}";font-weight:${f.weight};font-style:${f.style || "normal"};font-display:block;src:url(data:${mime[extname(p)]};base64,${data}) format("${fmt}")}`;
}).join("\n");

const boot = `\nCinematicDeck.boot({ scenes: window.DECK.scenes, theme: window.DECK.theme, transitions: window.DECK.transitions });\n`;
const html = shell
  .replaceAll("{{TITLE}}", D.title || "Presentation")
  .replaceAll("{{BG}}", D.theme.bg)
  .replaceAll("{{ACCENT}}", D.theme.accent)
  .replace("{{FONTS}}", () => fonts)
  .replace("{{RUNTIME}}", () => runtime)
  .replace("{{DECK}}", () => deckSrc + boot);
writeFileSync(outPath, html);
const kb = Math.round(Buffer.byteLength(html) / 1024);
console.log(`built ${outPath}: ${D.scenes.length} scenes, ${D.scenes.reduce((n, s) => n + s.beats.length, 0)} beats, ${kb} KB`);
