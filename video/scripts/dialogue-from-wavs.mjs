// Lays the two-person dialogue (gpu/dialogue-lines.json, voiced on linuxg3 into public/dialogue/) onto the
// Main timeline. Each line starts at its shot's start plus a lead-in, or a beat after the previous line ends,
// whichever is later (a line may set "at", seconds, to wait for something on screen). Writes src/narration.json (audio clips) and public/captions.json (one caption per line,
// with the speaker). Durations are read from the WAV headers.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { fps, shots } = JSON.parse(readFileSync(join(root, 'src/shots.json'), 'utf8'));
const lines = JSON.parse(readFileSync(join(root, 'gpu/dialogue-lines.json'), 'utf8'));
const LEAD_IN = 0.45; // seconds after a shot starts
const TURN = 0.32; // pause when the speaker changes
const SAME = 0.18; // pause when the same person keeps talking

const wavSeconds = (file) => {
  const b = readFileSync(join(root, 'public/dialogue', file));
  const rate = b.readUInt32LE(24);
  const bytesPerSec = b.readUInt32LE(28);
  let o = 12;
  while (o < b.length - 8) {
    const id = b.toString('ascii', o, o + 4);
    const size = b.readUInt32LE(o + 4);
    if (id === 'data') return size / bytesPerSec;
    o += 8 + size;
  }
  throw new Error(`${file}: no data chunk (rate ${rate})`);
};

let cursor = 0;
let prev = null;
const clips = [];
for (const line of lines) {
  const shot = shots.find((s) => s.id === line.shot);
  const seconds = wavSeconds(line.file);
  const earliest = shot.startSec + LEAD_IN;
  const after = prev ? cursor + (prev.who === line.who ? SAME : TURN) : 0;
  const start = Math.max(earliest, after, line.at ?? 0);
  clips.push({ ...line, start, seconds });
  cursor = start + seconds;
  prev = line;
}

const end = shots[shots.length - 1].endSec;
const late = clips.filter((c) => {
  const shot = shots.find((s) => s.id === c.shot);
  return c.start + c.seconds > shot.endSec + 1.5;
});
if (cursor > end - 0.5) throw new Error(`dialogue ends at ${cursor.toFixed(2)} s, after the ${end} s cut`);

writeFileSync(
  join(root, 'src/narration.json'),
  JSON.stringify(
    {
      fps,
      clips: clips.map((c) => ({
        shot: c.shot,
        who: c.who,
        file: `dialogue/${c.file}`,
        startFrame: Math.round(c.start * fps),
        durationInFrames: Math.ceil(c.seconds * fps) + 2,
        seconds: Number(c.seconds.toFixed(2)),
        text: c.caption,
      })),
    },
    null,
    2,
  ) + '\n',
);
writeFileSync(
  join(root, 'public/captions.json'),
  JSON.stringify(
    clips.map((c) => ({
      text: c.caption,
      speaker: c.who,
      startMs: Math.round(c.start * 1000),
      endMs: Math.round((c.start + c.seconds) * 1000),
      timestampMs: Math.round(c.start * 1000),
      confidence: null,
    })),
    null,
    2,
  ) + '\n',
);
for (const c of clips) console.log(`${c.start.toFixed(2).padStart(6)}s +${c.seconds.toFixed(2)}  shot ${c.shot}  ${c.who}: ${c.caption}`);
console.log(`ends at ${cursor.toFixed(2)} s of ${end} s`);
if (late.length) console.log(`spills past its shot by >1.5 s: ${late.map((c) => c.file).join(', ')}`);
