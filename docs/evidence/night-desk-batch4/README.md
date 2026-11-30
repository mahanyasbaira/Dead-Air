# Night Desk, batch 4: works on a phone

Captured on 2026-11-30 with the Playwright MCP against the Vite dev server (`/night-desk/`, port 5182), Chromium, reduced motion on. Every state was reached through the UI from a cleared `localStorage`; nothing was seeded.

Widths 1440, 390 and 320 px; `light` and `dark` are the emulated `prefers-color-scheme`. Full-page captures except the replay.

| File | How it was reached |
|---|---|
| `start-<w>-<scheme>.png` | Open the app. |
| `night-mid-<w>-<scheme>.png` | Start, then keys `1` and `2`. "Go to 206" is offered. |
| `night-log-<w>-<scheme>.png` | Then `3` (away 10 min), `L`, `1`: the log panel with one fact ticked and the missed message below. |
| `night-end-<w>-<scheme>.png` | Then `Enter`: the end line, with focus on "See what you knew". |
| `replay-opens-on-loss-<w>-<scheme>.png` | Then "See what you knew". Viewport only. |
| `picker-<w>-<scheme>.png` | Then "Choose another night": the guided night reads "Played, 1 missed". |

Checked in the same runs, at every width and scheme: no horizontal overflow (`scrollWidth` equals `clientWidth`), every button at least 44 px tall, focus on "See what you knew" at the end, the replay sentence "At 11:24 pm you were at 206. This message reached the duty phone and was never read." present, and Escape on the picker returns to the start screen.

## Retaken after the 2026-12-01 review
`night-mid`, `night-log`, `night-end` and `picker`, at 1440, 390 and 320 px, light and dark, were retaken the same way on the same server. The night screen now has one document order at every width: the actions first, then "Reached you" and "You did". At 1440 px the actions are in the left column. Each picker row shows the night's clock span ("11:10 to 11:30 pm") instead of "20 min". The guided row no longer opens with "Your first night, with a guide.", which repeated its title. The checks were run again: no horizontal overflow, no button under 44 px, the level-2 headings in the order "What do you do?", "Reached you", "You did", focus on "See what you knew" at the end, and the replay sentence present. `start-*` and `replay-opens-on-loss-*` did not change and were not retaken.
