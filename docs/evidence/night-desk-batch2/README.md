# Night Desk, batch 2: the guided night teaches the loss

Captured on 2026-11-30 with the Playwright MCP against the Vite dev server (`localhost:5182/night-desk/`), reduced motion on, storage cleared before each run. Every state was reached through the UI with the keyboard: Enter on Start, then `1` (read Priya's text), `2` (answer the chat), `3` (go to 206), `l`, `1`, `2`, Enter (log entry), Enter on "See what you knew".

| File | State |
|---|---|
| `start-<w>-<scheme>.png` | Start screen with "You are Jo Marlowe, on duty tonight." |
| `night-step3-<w>-<scheme>.png` | 11:18 pm, guide step 3: "Go to 206" offered, 10 min, away |
| `night-back-<w>-<scheme>.png` | 11:28 pm, back from 206: one missed line, guide step 4 |
| `night-end-<w>-<scheme>.png` | 11:30 pm, "Your shift is handed over." and the focused button |
| `replay-<w>-<scheme>.png` | The document: the loss sentence, the cursor at 11:28 pm, the loss line |

Widths 1440 and 390; schemes light and dark.

Known, left to later batches: at 390 px the night screen keeps two columns and clips the "You did" list in its inner scroll area (batch 4); at 390 px the replay diagram is cut off on the right (batch 3). The replay view's legend, slider and "Show a clear line" label in these captures come from replay work in progress in `packages/hindsight/src/replay`, not from this batch.
