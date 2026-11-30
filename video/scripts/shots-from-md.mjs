// Reads the shot table in video/SHOTS.md and writes video/src/shots.json.
// SHOTS.md is the source of truth; run `npm run shots` after editing it.
// With --check, exits 1 if shots.json is out of date instead of writing it.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const mdPath = join(root, 'SHOTS.md');
const outPath = join(root, 'src', 'shots.json');
const FPS = 30;

const toSeconds = (t) => {
  const m = /^(\d+):(\d{2})$/.exec(t.trim());
  if (!m) throw new Error(`Bad time "${t}" in SHOTS.md`);
  return Number(m[1]) * 60 + Number(m[2]);
};

const md = readFileSync(mdPath, 'utf8');
const rows = md
  .split('\n')
  .filter((line) => /^\|\s*\d+\s*\|/.test(line))
  .map((line) => line.split('|').slice(1, -1).map((c) => c.trim()));

const shots = rows.map(([n, time, shot, source, voice]) => {
  const [from, to] = time.split(/[–-]/);
  const startSec = toSeconds(from);
  const endSec = toSeconds(to);
  const quoted = /^"(.*)"$/.exec(voice);
  return {
    id: Number(n),
    time,
    startSec,
    endSec,
    startFrame: startSec * FPS,
    durationInFrames: (endSec - startSec) * FPS,
    shot,
    source,
    voice: quoted ? quoted[1] : null,
  };
});

if (shots.length === 0) throw new Error('No shot rows found in SHOTS.md');
shots.forEach((s, i) => {
  if (s.durationInFrames <= 0) throw new Error(`Shot ${s.id} has no duration`);
  const prev = shots[i - 1];
  if (prev && prev.endSec !== s.startSec) {
    throw new Error(`Gap or overlap between shot ${prev.id} and shot ${s.id}`);
  }
});

const json = JSON.stringify({ fps: FPS, shots }, null, 2) + '\n';
if (process.argv.includes('--check')) {
  const current = existsSync(outPath) ? readFileSync(outPath, 'utf8') : '';
  if (current !== json) {
    console.error('src/shots.json is out of date with SHOTS.md; run npm run shots');
    process.exit(1);
  }
  console.log(`shots.json matches SHOTS.md (${shots.length} shots)`);
} else {
  writeFileSync(outPath, json);
  const last = shots[shots.length - 1];
  console.log(`wrote src/shots.json: ${shots.length} shots, ${last.endSec} s, ${last.endSec * FPS} frames`);
}
