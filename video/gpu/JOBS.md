# Batch jobs for the video

Rules: `.kiro/steering/gpu-server.md`. One entry per job: date, command, model and licence, where it ran, runtime, outputs.
`video/gpu/transcribe.sh` appends its own entry when it runs.

## 2026-11-30 14:58 EST · scratch narration (Kokoro-82M)
- **Command:** `~/.cache/hindsight-kokoro-venv/bin/python video/gpu/narrate.py video/gpu/narration-lines.json video/gpu/out/narration`
  (run from `video/gpu/`; venv: Python 3.11 via uv, `kokoro==0.9.4`, `numpy<2`, spaCy `en_core_web_sm` 3.8.0, torch 2.15.0)
- **Model and licence:** Kokoro-82M (`hexgrad/Kokoro-82M`), Apache-2.0. Voice `af_heart`, speed 1.0, 24 kHz mono 16-bit.
- **Where:** this Mac's CPU (Apple M2 Pro). The GPU server was not used.
- **Why not the GPU:** the operator plan allows only one GPU check. At 14:52 EST `nvidia-smi` on `ets-g3` returned
  GPU 0: 31626 / 32768 MiB used (1142 MiB free) and GPU 1: 28728 / 32768 MiB used (4040 MiB free), so GPU 1 met the
  3 GB rule. A remote work folder was created and three job files were uploaded, but before the job started the
  operator directed that no further command run against the server and that the job run on the Mac CPU. No job
  ran on the server.
- **Runtime:** 10.8 s synthesis, 18 s wall clock including model load (model already downloaded by an earlier
  failed attempt that stopped before writing any WAV because the spaCy model was missing).
- **Outputs** (`video/gpu/out/narration/`, copied to `video/public/narration/`), durations measured from the WAV headers:

| File | Duration | Target (`video/NARRATION.md`) |
|---|---|---|
| `01-no-signal.wav` | 4.35 s | 4.0 s (over by 0.35 s; still ends at 0:04.85, inside the 5 s shot) |
| `02-problem.wav` | 6.50 s | 7.0 s |
| `03-night-desk.wav` | 4.67 s | 4.5 s (over by 0.17 s) |
| `04-dead-air.wav` | 4.33 s | 4.0 s (over by 0.33 s) |
| `05-kit.wav` | 3.20 s | 3.5 s |
| `06-kiro.wav` | 5.10 s | 6.0 s |
| `08-end.wav` | 2.08 s | 2.0 s (over by 0.08 s) |

- **Not cleaned up:** `/dev/shm/C837243072-hindsight/` on `ets-g3` still holds `narrate.py`, `narration-lines.json`
  and a job script (no secrets, no `planning/` files). No tmux session was created. The developer should delete the
  folder by hand: `ssh ets-g3 "sh -c 'rm -r /dev/shm/C837243072-hindsight'"`.

## 2026-11-30 15:05 EST · scratch narration on linuxg3 (replaces the Mac CPU take above)
- **Command:** `sh rerun.sh 1` in tmux `hindsight-narrate2`, inside `/dev/shm/$USER-hindsight` on `ets-g3`; runs
  `venv/bin/python narrate.py narration-lines.json out/narration`. Venv: Python 3.11 via uv, torch 2.6.0+cu124,
  `kokoro==0.9.4`, `numpy<2`, spaCy `en_core_web_sm` 3.8.0. (torch 2.5.1 failed: current transformers needs torch ≥ 2.6.)
- **Model and licence:** Kokoro-82M (`hexgrad/Kokoro-82M`), Apache-2.0. Voice `af_heart`, speed 1.0, 24 kHz mono 16-bit.
- **Where:** linuxg3, GPU 1 (Tesla V100S, `CUDA_VISIBLE_DEVICES=1`), 4040 MiB free at start. Peak VRAM 689 MiB.
- **Runtime:** 3.2 s synthesis, 14 s job including model load, 18 s torch install.
- **Outputs:** the same seven files and durations as the Mac take, now from the GPU, in `video/gpu/out/narration/`
  and `video/public/narration/`.
- **Cleanup:** `/dev/shm/C837243072-hindsight` deleted (including the files left by the earlier attempt); tmux sessions
  ended with the job.

## 2026-11-30 evening EST · two-person dialogue on linuxg3
- **Command:** `sh dialogue-g3.sh 1` in tmux `hindsight-dialogue`, inside `/dev/shm/$USER-hindsight` on
  `C837243072@linuxg3.engr.colostate.edu`; runs `venv/bin/python narrate.py dialogue-lines.json out/dialogue`.
  Four lines added later with `narrate.py dialogue-extra.json out/dialogue` in the same venv.
  Venv: Python 3.11 via uv, torch 2.6.0+cu124, `kokoro==0.9.4`, `numpy<2`, spaCy `en_core_web_sm` 3.8.0.
- **Model and licence:** Kokoro-82M (`hexgrad/Kokoro-82M`), Apache-2.0. Voices `af_heart` (Maya) and `am_michael`
  (Theo), speed 1.0, 24 kHz mono 16-bit. Both characters are invented.
- **Where:** GPU 1 (Tesla V100S, `CUDA_VISIBLE_DEVICES=1`); both GPUs showed 0 MiB used at start. Peak VRAM 730 MiB.
- **Runtime:** 1.6 s synthesis for the four extra lines; the first 24 lines ran inside a job that also built the venv.
- **Outputs:** 28 WAVs in `video/gpu/out/dialogue/`, copied to `video/public/dialogue/`; timed onto the edit by
  `video/scripts/dialogue-from-wavs.mjs`.
- **Cleanup:** `/dev/shm/C837243072-hindsight` deleted; no tmux sessions left.
