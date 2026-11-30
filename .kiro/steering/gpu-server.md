---
inclusion: fileMatch
fileMatchPattern: ["video/gpu/**/*", "scripts/gpu/**/*"]
---
# The shared GPU server (linuxg3)

Used only for one-off batch jobs for the video: generating a scratch narration track and transcribing the
final voice-over into captions. Nothing is hosted there, and nothing the apps need at runtime lives there.

## Facts (checked Nov 30)
- Host: **`ssh C837243072@linuxg3.engr.colostate.edu`** (key login, no password; `ets-g3` in `~/.ssh/config` is
  the same machine). The developer's VPN must be on. If `ssh C837243072@linuxg3.engr.colostate.edu true` fails, retry
  once after 30 s, then write a `blocked` entry for `user` and stop. Never try other hosts or credentials, and never
  type a password.
- The login shell is csh: wrap every remote command as
  `ssh C837243072@linuxg3.engr.colostate.edu "sh -c '...'"`. A server notice prints first.
  It asks agents to stay in scope, keep changes small and reversible, and close sessions when done. Follow it.
- 2× Tesla V100S 32 GB (sm_70: fp16 is fine; no bf16, no FP8; use torch 2.6.0 from the cu124 index). Both GPUs
  are partly in use by someone else's long-running model.
- **Every video GPU job runs on this server, whatever compute is free. Never skip it, never run a GPU job on the
  Mac, never wait for memory.** Run `nvidia-smi --query-gpu=index,memory.used,memory.total --format=csv` only to
  pick the GPU with the most free memory, pin it with `CUDA_VISIBLE_DEVICES`, and log the free memory in JOBS.md.
  If the GPU runs out of memory, retry on the server with a smaller model or `device=cpu` on the server's own CPU,
  and log that.
- No ffmpeg, no Node, no conda; system Python 3.9. The home quota is full; `/tmp` and `/var/tmp` are noexec.
  Work only in `/dev/shm/$USER-hindsight/` (about 13 GB free, wiped on reboot). Create a venv there.
- Other people use this machine. Only create, inspect or kill tmux sessions named `hindsight-*`. Never touch
  another process, session or file. Servers, if any, bind to 127.0.0.1 only. Never open a public port.

## Rules
- Inputs go up with `scp`, outputs come back to `video/gpu/out/`. Record each job in `video/gpu/JOBS.md`: date,
  command, model name and licence, GPU used, runtime, and output files.
- Only models with a licence that allows this use (for example Kokoro-82M, Apache-2.0; faster-whisper
  with Whisper weights, MIT). Write the licence into `video/gpu/JOBS.md`.
- Never copy project secrets, tokens or `planning/` files to the server. Upload only the script text or audio
  the job needs.
- When the job is done, delete `/dev/shm/$USER-hindsight/` and close the tmux session.
