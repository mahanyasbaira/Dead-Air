# Hindsight deck

A full-window animated presentation in one HTML file. Open `hindsight.html` in a browser and press → to advance.
Keys: ← back, F full screen, N notes, P notes window, O all scenes, A autoplay, M sound, B black screen.

- `hindsight.deck.js`: the scenes. Each scene builds in timed beats and has one speaker note per beat.
- `engine/`: the dependency-free runtime (Canvas 2D) and the build script that inlines it, the deck and the fonts.

Build:

    node presentation/engine/scripts/build.mjs presentation/hindsight.deck.js presentation/hindsight.html

A frozen still of any moment, for video or tests: `hindsight.html?seek=<scene>,<beat>,<seconds>`.
Deep link to a beat: `hindsight.html#<scene>-<beat>`.
