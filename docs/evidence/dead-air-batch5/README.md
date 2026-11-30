# Dead Air, Batch 5 screenshots

Taken on 2026-12-01 with the Playwright MCP against the Vite dev server
(`apps/dead-air`, port 5185). Each state is shown at 1440 x 900 and 390 x 844
CSS px, light and dark (`colorScheme` emulated), with no reduced-motion
preference. Full-page captures. Every state was reached through the UI; none
was seeded.

| File | How it was reached |
| --- | --- |
| `entry-*` | Fresh load with storage cleared. |
| `hear-it-*` | "Hear it" with microphone permission granted to the browser. Captured while 10 or 11 of 29 characters had decoded and the level strip was showing. In each of these four runs the browser's microphone heard nothing it could read and the run fell back with reason `self-cancelled`, so the bytes shown came over the simulated line. This is not a hardware check of the sound path. |
| `console-mid-send-*` | Solo, Booth, "Wind picking up at the stage", Enter. The page clock was installed and held, so the send stays on air: "Line: sending", the level strip (carrier on, flat) and "On air" in the Sent list. |
| `end-*` | The same run: the clock advanced, the first decision option chosen, then "Next minute" each time it appeared until "Minute 6 of 6. The drill has reached its last beat." |
| `replay-*` | "See the replay" from the end state. The replay itself is the kit's view, `packages/hindsight/src/replay`, which another session was changing during this batch. |

Retaken 2026-12-01 after review: `entry-*` now show the full notice, "Fiction. Practice drill. It does not replace your organisation's own training." Removed after looking: the medium weight on the notice, which competed with the title once it became a full sentence.
