// Reads the table in video/NARRATION.md and the scratch WAVs in public/narration/,
// then writes:
//   src/narration.json    start frame and length of every clip, for the Audio sequences
//   public/captions.json  one caption per spoken line (@remotion/captions Caption format),
//                         timed to the measured length of its WAV
// Caption text comes from SHOTS.md (via src/shots.json), so it reads "RAs" even
// though the scratch voice was given "R.A.s". The faster-whisper output of the
// real voice-over (video/gpu/transcribe.sh) replaces public/captions.json.
// Usage: node scripts/narration-from-md.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { fps, shots } = JSON.parse(readFileSync(join(root, 'src', 'shots.json'), 'utf8'));

// Length of a PCM WAV in seconds, from its fmt and data chunks.
const wavSeconds = (path) => {
  const buf = readFileSync(path);
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error(`${path} is not a WAV file`);
  }
  let byteRate = 0;
  for (let at = 12; at + 8 <= buf.length; ) {
    const id = buf.toString('ascii', at, at + 4);
    const size = buf.readUInt32LE(at + 4);
    if (id === 'fmt ') byteRate = buf.readUInt32LE(at + 16);
    if (id === 'data') {
      if (!byteRate) throw new Error(`${path}: data chunk before fmt chunk`);
      return size / byteRate;
    }
    at += 8 + size + (size % 2);
  }
  throw new Error(`${path}: no data chunk`);
};

const md = readFileSync(join(root, 'NARRATION.md'), 'utf8');
const rows = md
  .split('\n')
  .filter((l) => /^\|\s*\d+\s*\|/.test(l))
  .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
if (rows.length === 0) throw new Error('NARRATION.md: no table rows found');

const clips = rows.map(([shotId, , , frame, , file]) => {
  const id = Number(shotId);
  const shot = shots.find((s) => s.id === id);
  if (!shot || !shot.voice) throw new Error(`NARRATION.md row for shot ${shotId} has no voice line in SHOTS.md`);
  const startFrame = Number(frame);
  const name = file.replace(/`/g, '');
  const seconds = wavSeconds(join(root, 'public', 'narration', name));
  const durationInFrames = Math.ceil(seconds * fps);
  const shotEnd = shot.startFrame + shot.durationInFrames;
  if (startFrame < shot.startFrame || startFrame + durationInFrames > shotEnd) {
    throw new Error(`${name} (${seconds.toFixed(2)} s from frame ${startFrame}) does not fit shot ${id}`);
  }
  return { shot: id, file: `narration/${name}`, startFrame, durationInFrames, seconds, text: shot.voice };
});

writeFileSync(join(root, 'src', 'narration.json'), JSON.stringify({ fps, clips }, null, 2) + '\n');

const captions = clips.map((c) => {
  const startMs = Math.round((c.startFrame / fps) * 1000);
  const endMs = startMs + Math.round(c.seconds * 1000);
  return { text: c.text, startMs, endMs, timestampMs: startMs, confidence: null };
});
writeFileSync(join(root, 'public', 'captions.json'), JSON.stringify(captions, null, 2) + '\n');

for (const c of clips) {
  console.log(`shot ${c.shot}: ${c.file} frame ${c.startFrame} for ${c.durationInFrames} frames (${c.seconds.toFixed(2)} s)`);
}
console.log(`wrote src/narration.json and public/captions.json: ${clips.length} lines`);
