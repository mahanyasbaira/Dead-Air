# Hindsight

**Practise your first RA duty night before it happens.** Ten minutes of calls, knocks and texts, then a replay of what you knew at each choice.

Hindsight is a small kit for drills where information arrives late, damaged, or never. Afterwards, a replay shows what each person knew at the moment they decided. Two applications are built on it:

- **Night Desk**: a solo rehearsal of an RA's duty night. Messages, knocks and calls arrive while you are busy with something else, and every action costs minutes. The guided night always ends with one message you missed, and the replay opens on it.
- **Dead Air**: two roles at an outdoor festival passing messages over a bad line where only sound gets through. Messages are sent as audio tones. Talk over each other and both get garbled.

**Try it:** https://dead-air-src.vercel.app (no login, works offline after the first visit)

**Demo video:** _YouTube link_

Built for Kiroween 2026, category Skeleton Crew.

> All scenarios, people and places are invented. This is practice, and it does not replace any organisation's own training.

## What works today

| | |
|---|---|
| Kit (`packages/hindsight`) | Event log, reducer, seeded randomness, simulated clock, lossy channel, scenario schema and checker, replay view |
| Night Desk (`apps/night-desk`) | Guided first night plus three more nights, phone and desktop layouts, the replay with a share link, offline after first load |
| Dead Air (`apps/dead-air`) | "Hear it" sound check, Solo against a scripted partner, Two tabs on one device, replay one line per person, offline after first load |
| Two devices by sound | **Experimental.** The sound link (1200/2200 Hz tones, CRC-16 framing) passes its tests on generated audio. A real speaker-to-microphone run between two devices has not been done yet. |
| Tests | 1,277 passing: kit 309, Night Desk 325, Dead Air 566, tooling 77 (`pnpm test`, Dec 4) |

## Run it

```bash
pnpm install
pnpm dev        # http://localhost:5173
pnpm test       # boundary check, unit, property and rendered-UI tests
pnpm build      # typecheck and production build into dist/
```

Requires Node 20 or newer and pnpm 10.

## Make a new drill

A drill is a brief: who is there, what happens when, and what each person can choose. Night Desk's briefs are in `apps/night-desk/scenarios/briefs/`. Saving a brief in Kiro fires the `scenario-from-brief` hook, which asks the agent to turn it into a scenario file and its tests. The kit's `checkScenario` rejects a scenario that cannot be played, before it reaches a player.

## Layout

```
packages/hindsight   the kit: headless core, plus the replay view as a separate entry
apps/night-desk      app 1, imports the kit
apps/dead-air        app 2, imports the kit
site/                the landing page; scripts/site/assemble.mjs builds /, /night-desk/ and /dead-air/
video/               the demo video (Remotion), captures and dialogue
presentation/        the pitch deck, one HTML file
```

`scripts/boundaries` fails the test run if an app imports another app or reaches into the kit's internals.

## How it is built

Developed in [Kiro](https://kiro.dev). The `.kiro/` folder is part of the source:

| Folder | Contents |
|---|---|
| `.kiro/specs` | Six specs in EARS form (kit, Night Desk, Dead Air consoles, replay, signal chain, the first slice), each with requirements, design and tasks |
| `.kiro/steering` | Eleven files: product, stack and structure rules always loaded; design, signal, testing and GPU rules loaded by file type |
| `.kiro/hooks` | Five hooks: block pushes and deploys by the agent, verify before finishing, log each finished spec task, suggest a property test for new logic, turn a scenario brief into a scenario and its tests |
| `.kiro/agents` | Six custom agents: interface, signal engineer, scenario writer, cold reviewer, video producer, GPU runner |
| `.kiro/workflows` | A build-and-review loop and a pre-release check |
| `.kiro/settings/mcp.json` | Playwright MCP (drives the real apps in a browser) and context7 (library docs) |

Rules that must hold for every input are property tests (`*.prop.test.ts`, fast-check). The full log of what ran, including what failed, is in [`docs/KIRO-USAGE.md`](docs/KIRO-USAGE.md). Measured results and decisions are in [`docs/RESULTS.md`](docs/RESULTS.md).

## Third-party material

React, Vite, Vitest, fast-check, Playwright, Remotion; IBM Plex fonts (SIL Open Font Licence, `apps/night-desk/public/fonts/`); demo voices made with Dia-1.6B by Nari Labs (Apache-2.0); music and sound effects synthesized for the video. No code from before the hackathon was reused; the first commit is Nov 15, 2026.

## Licence

MIT. See [`LICENSE`](LICENSE).
