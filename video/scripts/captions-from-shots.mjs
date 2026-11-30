// Writes a scratch video/public/captions.json from the voice lines in src/shots.json.
// One caption per line, in the @remotion/captions Caption format. Timing is an
// estimate (0.3 s after the shot starts, about 0.4 s per word) and is replaced by
// the faster-whisper output of the real voice-over.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { shots } = JSON.parse(readFileSync(join(root, 'src', 'shots.json'), 'utf8'));

const captions = shots
  .filter((s) => s.voice)
  .map((s) => {
    const words = s.voice.split(/\s+/).length;
    const startMs = s.startSec * 1000 + 300;
    const endMs = Math.min(startMs + words * 400 + 600, s.endSec * 1000 - 200);
    return { text: s.voice, startMs, endMs, timestampMs: startMs, confidence: null };
  });

writeFileSync(join(root, 'public', 'captions.json'), JSON.stringify(captions, null, 2) + '\n');
console.log(`wrote public/captions.json: ${captions.length} scratch captions`);
