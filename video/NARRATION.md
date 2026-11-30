# Narration

Every voice line in `video/SHOTS.md`, in order. Shot 7 (numbers card) has no voice.

- **Start** is the time in the Main composition (30 fps) where the line begins: the shot's start plus a short lead-in.
- **Target** is the longest the spoken line should take. It assumes about 2.6 words per second, rounded up,
  and always leaves room before the shot ends.
- **Scratch file** is the generated placeholder voice in `video/public/narration/` (copied from
  `video/gpu/out/narration/`). The developer's real voice-over replaces it; `video/gpu/transcribe.sh` turns
  that recording into `captions.json`.

| Shot | Slot | Start | Frame | Target | Scratch file | Line |
|---|---|---|---|---|---|---|
| 1 | 0:00–0:05 | 0:00.5 | 15 | 4.0 s | `01-no-signal.wav` | "No Wi-Fi. No signal. This text crossed the room as sound." |
| 2 | 0:05–0:15 | 0:05.5 | 165 | 7.0 s | `02-problem.wav` | "New RAs face their first duty night with no rehearsal, and learn only afterwards what they missed." |
| 3 | 0:15–0:55 | 0:16.0 | 480 | 4.5 s | `03-night-desk.wav` | "Every action costs minutes. Afterwards: what had actually reached you." |
| 4 | 0:55–1:20 | 0:56.0 | 1680 | 4.0 s | `04-dead-air.wav` | "Same kit. Second app. Two people, linked only by sound." |
| 5 | 1:20–1:35 | 1:20.5 | 2415 | 3.5 s | `05-kit.wav` | "Add a brief, get a drill. That's the skeleton." |
| 6 | 1:35–2:15 | 1:36.0 | 2880 | 6.0 s | `06-kiro.wav` | "Specs said what to build. Hooks made sure it was true before anyone called it done." |
| 8 | 2:35–2:45 | 2:36.0 | 4680 | 2.0 s | `08-end.wav` | "Hindsight. Links below." |

Measured durations of the scratch files are in `video/gpu/JOBS.md`.

The scratch voice reads "RAs" as "R.A.s" so the TTS spells it out; the on-screen caption keeps "RAs".
