// Records the two apps for the video with Playwright, scripted inputs, same take every time.
// Serve the built site first (pnpm build, then any static server on dist/) and pass its URL:
//   node scripts/capture-apps.mjs http://127.0.0.1:5199
import { chromium } from 'playwright';
import { mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const base = process.argv[2] ?? 'http://127.0.0.1:5199';
const out = fileURLToPath(new URL('../public/capture/', import.meta.url));
mkdirSync(out, { recursive: true });
const pause = (p, ms) => p.waitForTimeout(ms);

async function record(name, size, play) {
  const tmp = join(out, `.tmp-${name}`);
  rmSync(tmp, { recursive: true, force: true });
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1, recordVideo: { dir: tmp, size } });
    const page = await ctx.newPage();
    await play(page);
    await ctx.close();
    const [file] = readdirSync(tmp);
    renameSync(join(tmp, file), join(out, `${name}.webm`));
    rmSync(tmp, { recursive: true, force: true });
    console.log(`wrote public/capture/${name}.webm`);
  } finally {
    await browser.close();
  }
}

// Night Desk, phone width: the guided night, ending on the replay opened at the missed message.
await record('night-desk', { width: 390, height: 844 }, async (p) => {
  await p.goto(`${base}/night-desk/`);
  await pause(p, 1800);
  await p.getByRole('button', { name: 'Start' }).click();
  await pause(p, 2600);
  for (const key of ['1', '2', '3', 'l', '1', '2']) {
    await p.keyboard.press(key);
    await pause(p, 2400);
  }
  await p.keyboard.press('Enter');
  await pause(p, 3000);
  await p.getByRole('button', { name: 'See what you knew' }).click();
  await pause(p, 6000);
  await p.mouse.wheel(0, 500);
  await pause(p, 5000);
});

// Dead Air, desktop: solo as Booth, type a message, send it as tones, log a decision.
await record('dead-air', { width: 1440, height: 810 }, async (p) => {
  await p.goto(`${base}/dead-air/`);
  await pause(p, 1600);
  await p.getByRole('button', { name: 'Solo' }).click();
  await pause(p, 1200);
  await p.getByRole('button', { name: 'Booth' }).click();
  await pause(p, 1500);
  await p.locator('input[type=text]').pressSequentially('Wind picking up at the stage, hold the set?', { delay: 45 });
  await pause(p, 600);
  await p.getByRole('button', { name: 'Send' }).click();
  await pause(p, 3500);
  await p.mouse.wheel(0, 380);
  await pause(p, 1500);
  await p.getByRole('button', { name: /Suggest holding/ }).click();
  await pause(p, 3500);
});
process.exit(0);
