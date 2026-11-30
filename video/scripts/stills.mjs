// Renders one still per shot of Main and Vertical into video/out/stills/.
// The frame is 2 s into the shot (or its middle, if shorter), so the shot's
// first caption is on screen. A Main shot made of several parts (src/edit.json)
// also gets one still per later part: main-NN-2.png, main-NN-3.png, 2 s into it.
// Usage: npm run stills [-- --only=Main|Vertical]
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import { renderStill, selectComposition } from '@remotion/renderer';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'out', 'stills');
mkdirSync(outDir, { recursive: true });

const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
const { fps, shots } = JSON.parse(readFileSync(join(root, 'src', 'shots.json'), 'utf8'));

// Mirrors verticalShots in src/shots.ts.
const vertical = [
  [1, 0, 5],
  [2, 5, 15],
  [3, 15, 24],
  [4, 24, 30],
].map(([id, s, e]) => ({ id, startFrame: s * fps, durationInFrames: (e - s) * fps }));

const pick = (s) => s.startFrame + Math.min(2 * fps, Math.floor(s.durationInFrames / 2));
const edit = JSON.parse(readFileSync(join(root, 'src', 'edit.json'), 'utf8')).shots;
const partLength = (p) =>
  p.kind === 'deck' ? p.ranges.reduce((n, r) => n + Math.ceil((r.to - r.from) / (r.step ?? 1)), 0) : p.frames;
const laterParts = (s) => {
  const parts = edit[String(s.id)]?.parts;
  if (!Array.isArray(parts)) return [];
  let at = s.startFrame;
  return parts.map((p, i) => {
    const part = { index: i + 1, startFrame: at, durationInFrames: partLength(p) };
    at += part.durationInFrames;
    return part;
  }).slice(1);
};
const pad = (n) => String(n).padStart(2, '0');
const jobs = [
  ...shots.flatMap((s) => [
    { comp: 'Main', name: `main-${pad(s.id)}`, frame: pick(s) },
    ...laterParts(s).map((p) => ({ comp: 'Main', name: `main-${pad(s.id)}-${p.index}`, frame: pick(p) })),
  ]),
  ...vertical.map((s) => ({ comp: 'Vertical', name: `vertical-${String(s.id).padStart(2, '0')}`, frame: pick(s) })),
].filter((j) => !only || j.comp === only);

console.log('bundling…');
const serveUrl = await bundle({ entryPoint: join(root, 'src', 'index.ts') });
const comps = {};
for (const job of jobs) {
  comps[job.comp] ??= await selectComposition({ serveUrl, id: job.comp });
  const output = join(outDir, `${job.name}.png`);
  await renderStill({ serveUrl, composition: comps[job.comp], frame: job.frame, output, imageFormat: 'png' });
  console.log(`${job.comp} frame ${job.frame} -> out/stills/${job.name}.png`);
}
