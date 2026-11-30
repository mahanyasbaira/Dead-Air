# Demo video: shot list

Target 2:45, hard limit under 3:00. 1920×1080, 30 fps, captions on every spoken line. A 30-second vertical
(1080×1920) cut for social media comes from the same footage.

Rule for every shot: **show only what a committed file proves ran.** If a shot depends on something that has
not happened yet (marked *needs*), drop it or replace it with the fallback.

| # | Time | Shot | Source | On screen / voice |
|---|---|---|---|---|
| 1 | 0:00–0:05 | Two real devices with airplane mode visible. One plays tones; the other prints the message. | Filmed by the developer on a phone. *Needs* the two-device test to pass. Fallback: two browser tabs, with "Two tabs on one laptop" on screen. | "No Wi-Fi. No signal. This text crossed the room as sound." |
| 2 | 0:05–0:15 | The problem line on paper. | Deck scene `agenda`, beats 1–3: the dull slide, the message in the corner, "Did you see it?" | "New RAs face their first duty night with no rehearsal, and learn only afterwards what they missed." |
| 3 | 0:15–0:55 | Night Desk guided night at phone width: a text arrives, you go to 206, a message arrives while you're away and expires. The replay opens on the line that stops short. | Playwright capture, fixed seed, 390×844. *Needs* the guided night to show a loss. | "Every action costs minutes. Afterwards: what had actually reached you." |
| 4 | 0:55–1:20 | Dead Air: "Hear it", then two roles; a collision garbles both; a read-back. The same replay, one line per person. | Playwright capture, 1920×1080, plus deck scene `sound`. | "Same kit. Second app. Two people, linked only by sound." |
| 5 | 1:20–1:35 | The kit: one pipeline, two apps. Two folders, one import. | Deck scene `kit`, then a code pan of `packages/hindsight/src/index.ts`. | "Add a brief, get a drill. That's the skeleton." |
| 6 | 1:35–2:15 | Kiro: spec panel pan; red property test with its seed and shrunk counterexample; the Stop hook refusing "done"; the guard hook blocking `git push`; one workflow run; Playwright MCP driving the app. 2–4 s each. | Screen recordings by the developer in Kiro, plus deck scene `kiro`. Only beats with a file in `docs/evidence/`. | "Specs said what to build. Hooks made sure it was true before anyone called it done." |
| 7 | 2:15–2:35 | Real numbers card: test count, real-device result, RA session numbers and one quote. | Deck card. Only true numbers; leave out anything not measured. | — |
| 8 | 2:35–2:45 | Live URL, repo link, "Kiroween 2026 · Skeleton Crew". | Deck scene `end`. | "Hindsight. Links below." |

## Never in the video
Third-party logos or trademarks, copyrighted music, real university or residence hall names, browser chrome,
bookmarks, notifications, personal accounts, or any claim the repository cannot back up.
