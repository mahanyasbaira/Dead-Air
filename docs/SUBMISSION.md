# Devpost submission draft

A draft to rewrite in your own words before pasting. Every number and claim below is backed by a file in this
repository; the file is named in brackets where it matters. Delete the bracketed notes before you paste.

---

## Project name
Hindsight

## Tagline (under 200 characters)
Practise your first RA duty night before it happens. A skeleton kit for drills where messages arrive late or never, and a replay of what you knew at each choice.

## Category
Skeleton Crew

## Links
- Live: https://dead-air-src.vercel.app
- Code: https://github.com/mahanyasbaira/Dead-Air (MIT)
- Video: _YouTube link_

---

## Inspiration
11:24 pm, you're up on the second floor asking 206 to turn the music down, and a text comes in on the duty phone that you don't see until you're back at the desk. Nobody warns you about that part. New RAs get trained on policy, then do their first duty night alone, and the stuff you missed you find out about the next morning.

Live role-play is the usual fix, but it needs actors and a staff member's evening. I wanted something you could open in a browser the night before, play in ten minutes, and get it wrong in private.

[Add one real line of your own here if you have one, like your own first duty night. Leave it out if not.]

## What it does
**Night Desk** is a duty night on your phone. Priya in 204 texts that the music in 206 is loud again, then the floor chat starts asking about the bass. Every action costs minutes, reading a text, answering the chat, walking up to 206. While you're upstairs another text comes in and nobody reads it. When the night ends the replay opens right on that minute and shows what had actually reached you when you chose, not what you know now. The guided night is built so this happens on every seed (a property test plays it 200 times with random seeds, `apps/night-desk/src/model/guided-loss.prop.test.ts`). There are three more nights after that one.

**Dead Air** is the same kit running a totally different drill. Two people at an outdoor festival, a Booth and a Tower, and the only line between them is sound. Messages go out as audio tones, and if both of you send at once both messages get garbled, so you learn to keep it short and read it back. You can play Solo against a scripted partner or across two tabs. There's also a two-device mode, speaker to microphone with no network at all, but I'm calling it experimental because the modem passes its tests on generated audio and I haven't run it between two real phones yet.

Both apps work offline after the first visit, there's no login, and runs are seeded, so a whole group of new RAs can get the exact same night.

## How I built it: the skeleton
`packages/hindsight` is the kit. It has an append-only event log, a reducer, seeded randomness, a simulated clock, a lossy channel, a scenario schema and checker, and the replay view. `apps/night-desk` and `apps/dead-air` are separate folders that import it, and a boundary check fails the build if an app reaches into the other app or into the kit's internals (`scripts/boundaries`). It also fails if words like "resident" or "booth" show up in the kit, which caught me once while writing this.

A new drill starts as a brief: who's there, what happens when, what each person can choose. Saving a brief in Kiro fires a hook that asks the agent to turn it into a scenario file and its tests, and the kit's checker refuses a scenario that can't actually be played.

## How I used Kiro
- **Specs.** Six specs in EARS form, each with requirements, design and tasks [`.kiro/specs/`]: the kit, Night Desk, the Dead Air consoles, the replay, the signal chain, and the first slice. Tasks ran one at a time through spec-task sub-agents, and a hook logged each finished task to `docs/KIRO-USAGE.md`.
- **Property-based testing.** Requirements that must hold for every input are property tests with fast-check. 1,277 tests pass in total: kit 309, Night Desk 325, Dead Air 566, tooling 77.
- **Hooks.** Five of them. The one that mattered most is `verify-before-done`: when the agent stops, it runs typecheck and tests, and sends the agent back with the real output if they fail. After one Night Desk task the agent said it was done; the hook ran the suite and a replay property failed on seed 971708861. The agent could not finish until that was fixed [`docs/KIRO-USAGE.md`, "Stop hook failure"]. A guard hook blocks the agent from pushing, deploying or deleting; I do those by hand.
- **Steering.** Eleven files. Product, stack and structure rules load every time; design, signal-processing, testing and GPU rules load only when matching files are open.
- **Custom agents.** Six, each with a narrow scope and its own file-write permissions: interface, signal engineer, scenario writer, a cold reviewer that reads the work without the author's notes, a video producer and a GPU runner.
- **Workflows.** A build-and-review loop that repeats until the reviewer returns `VERDICT: APPROVED`, and a pre-release check.
- **MCP.** Playwright MCP drove the real apps in a browser for checks and screenshots [`docs/evidence/`]; context7 for library docs.
- **Kiro IDE and Kiro Crew.** All building happened in the Kiro IDE. Kiro Crew ran scheduled night checks at 2 am (typecheck, tests, build) and wrote a short report each time; it was only allowed to check, never to edit or commit. [Check before pasting: say whether you used the Kiro CLI or Kiro Web at all. If not, say so in one line.]
- **Powers.** I didn't use Kiro powers. Steering, hooks and the two MCP servers covered what this project needed.
- **Spec-driven versus vibe coding.** The first slice was a vibe session against a short spec. It worked, but its own test assumed the wrong timeline, and what it called a manual check was a jsdom test. After that everything went through specs with property tests, and I added Playwright MCP so checks ran in a real browser.

## Challenges
The hardest one was the guided night. It has to lose exactly one message for every seed, or the lesson doesn't land, but it can't feel rigged either. That became a property test before it became a feature.

Making the replay readable on a 390 px screen took three rounds. The lines for messages that never arrived stop short of the person, and getting that to read at phone width without labels colliding was most of a day.

And sound in a browser is just hard. The modem works on generated audio. A real room with a fridge humming in it is still ahead of me.

## What I'm proud of
After one Night Desk task the agent said it was done. The stop hook ran the tests anyway and a replay property failed on seed 971708861, one seed out of the run. It couldn't finish until that was fixed, and I wouldn't have caught it by reading the diff.

## What I learned
Most of my time went into writing down what has to always be true, not into code. The agent writes faster than I can review, so the specs and the hooks ended up being the actual review. I'm still not sure where the line is between a spec that helps and one that just slows the agent down, I rewrote the Night Desk one twice.

## What's next
Run the two-device test in a real room, then put the guided night in front of new RAs and see whether the replay changes what they do on their second night. After that, more nights: a lockout, a fire alarm, a welfare check.

## Built with
TypeScript, React, Vite, Vitest, fast-check, Playwright, Remotion, Kiro.

## Third-party material
IBM Plex fonts (SIL Open Font Licence). Demo video voices made with Dia-1.6B by Nari Labs (Apache-2.0); music and sound effects were synthesized for this video. The two people in the video are invented. No code from before the hackathon was reused; the first commit is Nov 15, 2026.

---

## Bonus prize fields (fill in yourself)
- **Best Student Project:** LinkedIn URL, student email, year, degree, school.
- **Blog:** public post URL. It must say it was written as part of the Kiroween 2026 hackathon.
- **Social Blitz:** post URL. The post must start with `#KiroweenHackathon26` and name your favourite Kiro feature.
