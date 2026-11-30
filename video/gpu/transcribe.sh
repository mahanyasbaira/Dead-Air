#!/usr/bin/env bash
# Transcribe the developer's voice-over into captions for Remotion.
#
#   video/gpu/transcribe.sh path/to/voice-over.wav
#
# Follows .kiro/steering/gpu-server.md: always runs on linuxg3, picks the GPU with the most free memory
# (pinned with CUDA_VISIBLE_DEVICES), works only in /dev/shm/$USER-hindsight inside a tmux session
# named hindsight-transcribe, uploads only the WAV and transcribe.py, downloads captions.json to
# video/gpu/out/, appends the job to video/gpu/JOBS.md, then deletes the remote folder and closes the
# session. No port is opened. It never falls back to the Mac; with under 1.5 GB free it uses small.en.
#
# Model: faster-whisper (MIT) with OpenAI Whisper weights (MIT), word timestamps, int8_float16.
# large-v3 with 6 GB free, medium.en with 1.5 GB, otherwise small.en (about 0.5 GB at int8_float16).
set -euo pipefail

HOST=C837243072@linuxg3.engr.colostate.edu
SESSION=hindsight-transcribe
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT_DIR="$HERE/out"
JOBS="$HERE/JOBS.md"

WAV="${1:?usage: transcribe.sh <file.wav>}"
[ -f "$WAV" ] || { echo "no such file: $WAV" >&2; exit 1; }
case "$WAV" in *.wav|*.WAV) ;; *) echo "expected a .wav file (the server has no ffmpeg)" >&2; exit 1 ;; esac

# Remote commands go through sh because the login shell is csh; the server notice is filtered out.
remote() { ssh "$HOST" "sh -c '$1'" 2>/dev/null | sed -n '/^@@/,$p' | sed '1d'; }

if ! ssh "$HOST" true >/dev/null 2>&1; then
  echo "ssh $HOST failed (is the VPN on?). Not trying any other host." >&2
  exit 2
fi

RUSER="$(remote 'echo @@; echo $USER')"
W="/dev/shm/$RUSER-hindsight"

# Pick the GPU with the most free memory. No minimum: the job always runs here.
GPU_LINE="$(remote 'echo @@; nvidia-smi --query-gpu=index,memory.used,memory.total --format=csv,noheader,nounits' \
  | awk -F', *' 'BEGIN { best=-1 } { free=$3-$2; if (free>best) { best=free; idx=$1 } } END { if (best>=0) print idx, best }')"
[ -n "$GPU_LINE" ] || { echo "nvidia-smi gave no output on $HOST" >&2; exit 3; }
GPU="${GPU_LINE%% *}"; FREE="${GPU_LINE##* }"
if [ "$FREE" -ge 6144 ]; then MODEL=large-v3; elif [ "$FREE" -ge 1536 ]; then MODEL=medium.en; else MODEL=small.en; fi
echo "GPU $GPU has $FREE MiB free; model $MODEL, int8_float16"

cleanup() {
  remote "echo @@; tmux kill-session -t $SESSION 2>/dev/null; rm -rf $W; echo cleaned" || true
}
trap cleanup EXIT

# The job file: venv in /dev/shm, CUDA 12 runtime libs from pip (ctranslate2 needs cuBLAS and cuDNN 9).
JOB_FILE="$(mktemp -t hindsight-job)"
cat > "$JOB_FILE" <<EOF
#!/bin/sh
cd "$W" || exit 1
export TMPDIR="$W/tmp" PIP_CACHE_DIR="$W/pip-cache" HF_HOME="$W/hf" XDG_CACHE_HOME="$W/cache"
export CUDA_VISIBLE_DEVICES="$GPU"
mkdir -p "\$TMPDIR"
{
  python3 -m venv venv && . venv/bin/activate &&
  pip install -q --upgrade pip &&
  pip install -q "faster-whisper==1.1.1" nvidia-cublas-cu12 "nvidia-cudnn-cu12==9.*" &&
  LIBS="\$(python -c "import os, nvidia.cublas.lib as a, nvidia.cudnn.lib as b; print(os.path.dirname(a.__file__) + ':' + os.path.dirname(b.__file__))")" &&
  LD_LIBRARY_PATH="\$LIBS" python transcribe.py input.wav captions.json "$MODEL" cuda int8_float16
} > job.log 2>&1
echo \$? > exit.code
EOF

remote "echo @@; mkdir -p $W && chmod 700 $W"
scp -q "$WAV" "$HOST:$W/input.wav"
scp -q "$HERE/transcribe.py" "$HOST:$W/transcribe.py"
scp -q "$JOB_FILE" "$HOST:$W/job.sh"
rm -f "$JOB_FILE"

START=$(date +%s)
remote "echo @@; tmux new-session -d -s $SESSION sh $W/job.sh"

# Poll until the job writes its exit code (at most 30 minutes).
for _ in $(seq 1 180); do
  CODE="$(remote "echo @@; cat $W/exit.code 2>/dev/null")"
  [ -n "$CODE" ] && break
  sleep 10
done
RUNTIME=$(( $(date +%s) - START ))
LOG="$(remote "echo @@; tail -5 $W/job.log 2>/dev/null")"
echo "$LOG"
if [ "${CODE:-}" != "0" ]; then
  echo "Job failed or timed out (exit ${CODE:-none}) after ${RUNTIME}s; nothing downloaded." >&2
  exit 4
fi

mkdir -p "$OUT_DIR"
scp -q "$HOST:$W/captions.json" "$OUT_DIR/captions.json"
WORDS="$("$(command -v python3)" -c 'import json,sys;print(len(json.load(open(sys.argv[1]))))' "$OUT_DIR/captions.json")"

cat >> "$JOBS" <<EOF

## $(date "+%Y-%m-%d %H:%M %Z") · transcribe $(basename "$WAV")
- **Command:** \`video/gpu/transcribe.sh $WAV\`
- **Model and licence:** faster-whisper 1.1.1 (MIT), Whisper $MODEL weights (MIT); int8_float16, word timestamps
- **Where:** $HOST, GPU $GPU (CUDA_VISIBLE_DEVICES=$GPU), $FREE MiB free at start
- **Runtime:** ${RUNTIME}s including venv setup and model download
- **Output:** \`video/gpu/out/captions.json\`, $WORDS words
- **Cleanup:** remote folder deleted and tmux session $SESSION closed by the script's exit trap
EOF

echo "Wrote $OUT_DIR/captions.json ($WORDS words). To use it in the video:"
echo "  cp \"$OUT_DIR/captions.json\" \"$HERE/../public/captions.json\""
