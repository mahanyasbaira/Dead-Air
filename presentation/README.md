# Hindsight deck

A full-window animated presentation in one HTML file. Open `hindsight.html` in a browser and press → to advance.
Keys: ← back, F full screen, N notes, P notes window, O all scenes, A autoplay, M sound, B black screen.

- `hindsight.deck.js`: the scenes. Each scene builds in timed beats and has one speaker note per beat.
- `engine/`: the dependency-free runtime (Canvas 2D) and the build script that inlines it, the deck and the fonts.

Build:

    node presentation/engine/scripts/build.mjs presentation/hindsight.deck.js presentation/hindsight.html

A frozen still of any moment, for video or tests: `hindsight.html?seek=<scene>,<beat>,<seconds>`.
Deep link to a beat: `hindsight.html#<scene>-<beat>`.
Beats are numbered from 0. `<seconds>` runs past the beat's animation into its hold; the frame is the same each time.
A window taller than it is wide (the 1080x1920 vertical cut) draws each scene's `drawPortrait` layout instead of `draw`.
PNG sequences for the video, one per 1/30 s:
    node video/scripts/deck-frames.mjs <scene> [--beats 0,1] [--holds 1,2] [--size 1080x1920]
    node video/scripts/deck-frames.mjs --list
Inspection stills of every beat: `node video/scripts/deck-stills.mjs [--size 1080x1920]` (written to `video/out/deck-stills/`).
The `numbers` scene shows only counts a file proves. Its TODO entries (`device`, `ra`) have `value: null` and stay out of the deck until filled.
