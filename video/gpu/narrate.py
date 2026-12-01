"""Narration and dialogue: one WAV per line with Kokoro-82M (Apache-2.0). A line may set "voice" and "speed".

Usage: python narrate.py narration-lines.json out/
Runs on CUDA when available (pin the GPU with CUDA_VISIBLE_DEVICES), otherwise CPU.
Writes 24 kHz mono 16-bit WAVs with the standard library, so no ffmpeg or libsndfile is needed.
"""
import json
import os
import sys
import time
import wave

import numpy as np
import torch
from kokoro import KPipeline

VOICE = "af_heart"
SPEED = 1.0
RATE = 24000


def main() -> None:
    lines_path, out_dir = sys.argv[1], sys.argv[2]
    os.makedirs(out_dir, exist_ok=True)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"device={device} torch={torch.__version__}", flush=True)
    pipeline = KPipeline(lang_code="a", device=device)
    with open(lines_path, encoding="utf-8") as f:
        lines = json.load(f)
    t0 = time.time()
    for line in lines:
        chunks = [np.asarray(audio, dtype=np.float32) for _, _, audio in
                  pipeline(line["text"], voice=line.get("voice", VOICE), speed=line.get("speed", SPEED), split_pattern=r"\n+")]
        audio = np.concatenate(chunks)
        pcm = (np.clip(audio, -1.0, 1.0) * 32767).astype("<i2")
        path = os.path.join(out_dir, line["file"])
        with wave.open(path, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(RATE)
            w.writeframes(pcm.tobytes())
        print(f"{line['file']} {len(audio) / RATE:.2f}s", flush=True)
    if device == "cuda":
        print(f"peak_vram_mib={torch.cuda.max_memory_allocated() / 2**20:.0f}", flush=True)
    print(f"synth_seconds={time.time() - t0:.1f}", flush=True)


if __name__ == "__main__":
    main()
