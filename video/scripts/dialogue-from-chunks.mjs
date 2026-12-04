// Times the Dia dialogue chunks into the film.
// Reads gpu/dia/script.json, gpu/dia/pick.json ({chunkId: wavName}) and gpu/dia/words.json (Whisper word
// timestamps per wav). Copies the picked wavs to public/dialogue2/, writes src/narration.json and
// public/captions.json. A chunk's first word lands on its `at` second, or just after the previous chunk ends.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const script = read('gpu/dia/script.json');
const pick = read('gpu/dia/pick.json');
const words = read('gpu/dia/words.json');
const FPS = 30;
const NAME = { M: 'Maya', T: 'Theo' };
const MAX = 96;

const wavSeconds = (file) => {
  const b = fs.readFileSync(file);
  return b.readUInt32LE(40) / b.readUInt32LE(28);
};
// Splits a long caption at sentence ends into parts no longer than MAX characters.
const parts = (text) => {
  const sentences = text.match(/[^.?!]+[.?!]+["']?\s*|[^.?!]+$/g) ?? [text];
  const out = [];
  for (const s of sentences) {
    if (out.length && (out[out.length - 1] + s).length <= MAX) out[out.length - 1] += s;
    else out.push(s);
  }
  return out.map((s) => s.trim()).filter(Boolean);
};

fs.mkdirSync(path.join(root, 'public/dialogue2'), { recursive: true });
const clips = [];
const captions = [];
let prevEnd = 0;
for (const c of script.chunks) {
  const name = pick[c.id];
  const src = path.join(root, 'gpu/dia/out', name);
  fs.copyFileSync(src, path.join(root, 'public/dialogue2', name));
  const w = words[name].words.filter((x) => x[1] !== null);
  const lead = w[0][1];
  const lastWord = w[w.length - 1][2] ?? words[name].dur;
  const start = Math.max(c.at, prevEnd + 0.25) - lead;
  const secs = wavSeconds(src);
  clips.push({ shot: c.id, file: `dialogue2/${name}`, startFrame: Math.round(start * FPS), durationInFrames: Math.ceil(secs * FPS), seconds: secs });
  prevEnd = start + lastWord;
  // Map lines onto the word list by share of spoken characters.
  const sayLen = c.lines.map((l) => l.say.replace(/\([^)]*\)/g, '').length);
  const total = sayLen.reduce((a, b) => a + b, 0);
  const wordChars = w.map((x) => x[0].trim().length + 1);
  const wTotal = wordChars.reduce((a, b) => a + b, 0);
  let wi = 0;
  let acc = 0;
  let done = 0;
  c.lines.forEach((l, li) => {
    done += sayLen[li];
    const target = (done / total) * wTotal;
    const first = wi;
    while (wi < w.length && (acc + wordChars[wi] <= target + 2 || li === c.lines.length - 1)) acc += wordChars[wi++];
    const last = Math.max(first, wi - 1);
    const t0 = w[first][1];
    const t1 = w[last][2] ?? w[last][1] + 0.4;
    const ps = parts(l.cap);
    const pl = ps.reduce((a, p) => a + p.length, 0);
    let pt = t0;
    for (const p of ps) {
      const d = ((t1 - t0) * p.length) / pl;
      captions.push({ text: p, speaker: NAME[l.who], startMs: Math.round((start + pt) * 1000), endMs: Math.round((start + pt + d) * 1000) + (p === ps[ps.length - 1] ? 250 : 0), timestampMs: Math.round((start + pt) * 1000), confidence: null });
      pt += d;
    }
  });
}
fs.writeFileSync(path.join(root, 'src/narration.json'), JSON.stringify({ fps: FPS, clips }, null, 2) + '\n');
fs.writeFileSync(path.join(root, 'public/captions.json'), JSON.stringify(captions, null, 2) + '\n');
for (const k of clips) console.log(k.shot, (k.startFrame / FPS).toFixed(2), '+', k.seconds.toFixed(2));
console.log('dialogue ends', prevEnd.toFixed(2), 's');
