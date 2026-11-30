# Night Desk 1.3 simulated playthrough

Automated simulation. Not a human playthrough. The developer's manual playthrough and the manual 60-second check have not been run.

- Run on: 2026-11-30 13:15 EST (machine clock). The folder name keeps the date given in the request.
- Method: headless Chromium driven by the Playwright MCP server (no dependency added), 1280×800 viewport.
- Bundle: `pnpm build` at root (exit 0), then `pnpm exec vite preview --port 4174 --strictPort` in `apps/night-desk`. URL `http://localhost:4174/night-desk/`.
- Before timing: localStorage and sessionStorage cleared, earlier service workers on the origin unregistered, then a fresh load.
- Times are wall-clock milliseconds in the Playwright process from the start of the fresh `goto`, so they include page load. A human adds reading time on top.

## Steps

| Step | Result | Time from load |
| --- | --- | --- |
| Open `/night-desk/` | Start screen rendered. Text: "Night Desk / A rehearsal of a duty night, for new resident assistants before their first one. / This is practice with invented scenarios. It does not replace your own organisation's training. / Start". One button on the page; it has focus. | 65 ms |
| Press Enter | Night opens. Clock heading "11:10 pm"; first item "music in 206 is loud again" shown. | 283 ms |
| Key `1` "Read the text and reply that you are on your way" (first choice) | Clock 11:10 → 11:15 pm | 335 ms |
| Key `2` "Answer the floor chat" | 11:15 → 11:18 pm | |
| Key `C` "Phone Ms Alder, the staff member on call" | 11:18 → 11:21 pm | |
| Key `3` "Open the door to the student who knocked" | 11:21 → 11:24 pm | |
| Key `L` "Write a log entry", then `1`, Enter | Log panel opened, one fact ticked, recorded; 11:24 → 11:26 pm | |
| Key `W` "Wait a couple of minutes" | 11:26 → 11:28 pm | |
| Key `C` "Phone Ms Alder, the staff member on call" | Night ends; heading "The night is over" | |
| Replay | Group "Replay: Guided first night" present with a "Jo Marlowe" row; no action buttons left; no extra click | 459 ms |

Every action button's visible `kbd` matched its `aria-keyshortcuts` key.

Screenshots: `01-start.png`, `02-night-start.png`, `03-after-first-choice.png`, `04-replay.png` (full page).

## Console and network

On the app preview (`localhost:4174`):
- No uncaught page errors. No HTTP responses with status ≥ 400.
- 1 error and 1 warning, both from service worker registration: `Failed to register a ServiceWorker for scope ('http://localhost:4174/night-desk/') with script ('http://localhost:4174/night-desk/sw.js'): The script has an unsupported MIME type ('text/html').`
- Cause: `sw.js` is written by `scripts/site/assemble.mjs` into the root `dist/night-desk/`, not into `apps/night-desk/dist/`. The app-level preview falls back to `index.html` for the missing file (`curl` showed `200 text/html`). The app logs the warning and carries on, as `register-sw.ts` intends.

Cross-check on the assembled site (`python3 -m http.server 4175` in root `dist/`, stopped afterwards):
- `GET /night-desk/sw.js` → `200 text/javascript`. Registration succeeded: scope `http://127.0.0.1:4175/night-desk/`, active worker present (state "activating" when read).
- Fonts: IBMPlexSans-Regular, IBMPlexSans-Medium, IBMPlexMono-Regular all `200 font/woff2`; `document.fonts` reports all three loaded.
- One console error: `GET /favicon.ico` 404. The site has no favicon; the browser requests it at the root.

## Observations for the human playthrough (not judged here)

- In `04-replay.png` some decision labels sit on top of message lines ("Read the text and reply…" and "Open the door to the student who knocked" are crossed by lines).
- The brief says "The staff member on call was called at 11:18 pm", and the habit "Time to call the staff member" says "This night had no such moment." Both may be correct (no item in this night needs a professional), but a reader may find the pair confusing.

Both servers were stopped and the browser closed; nothing listens on 4174 or 4175.
