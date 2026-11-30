# Replay readability, both apps

Captured on 2026-12-01 with the Playwright MCP (Chromium), against the Vite dev servers: Night Desk on port 5183, Dead Air on port 5184. Reduced motion was emulated for every capture. Light and dark come from the emulated `prefers-color-scheme`.

Files are named `<app>-<width>-<appearance>.png` (whole page, closed record) and `<app>-<width>-<appearance>-selected.png` (the first decision selected with the keyboard: Tab focus, then Enter). Widths are 1440, 1280 and 390 px. The 1280 captures have no selected state.

## How each state was reached

- **Night Desk.** The guided first night was played through the interface (Start, then the listed choices), and the replay's "Copy link" gave a `#r=` link. Every capture opens that link. The record has five choices from 11:10 pm to 11:24 pm and no missed item.
- **Dead Air.** A Solo run as Booth was played through the interface. The player sent "Wind picking up at the stage", chose "Ask Tower for a status check" at minute 5, and opened the replay. "Copy link" gave a `#s=` link, and every capture opens that link, so these show the shared-replay screen.

## What to look at

- Decision labels sit in a gutter outside the lines. No signal line crosses a label.
- The time axis sits inside the view box. Dead Air's axis reads "Minute" once, with plain numbers on the ticks. Night Desk keeps clock times.
- The legend is the same list in both apps: square, circle, line, then the role line styles (Dead Air only, since it has two roles).
- At 390 px the diagram is at full scale inside a frame that scrolls sideways, and the text timeline is open.
- In the selected captures the focused decision shows the 2 px ink outline, and what was not yet known is faded.
- In each capture a script compared every SVG text box with the SVG's own box. None fell outside, at any width or appearance.

## Work in progress from other batches

The apps were being edited at the same time as these captures. Night Desk's lane label "You (Jo Marlowe)", its lines to Ms Alder and its summary sentences come from the Night Desk batch. Dead Air's header, "Line: quiet" and the "Minute N" time format come from the Dead Air batch. Night Desk's 64 px side margins at 390 px, which leave a 264 px frame, also belong to the Night Desk batch.

## Not checked here

Printing, a screen-reader pass, and real mobile devices.
