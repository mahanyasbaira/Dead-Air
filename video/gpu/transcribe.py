"""Transcribe one WAV with faster-whisper into Remotion's caption format.

Usage: python transcribe.py <in.wav> <out.json> <model> <device> <compute_type>
Output: a JSON array of @remotion/captions `Caption` objects:
  { "text": " word", "startMs": 0, "endMs": 320, "timestampMs": 160, "confidence": 0.98 }
Text keeps faster-whisper's leading space, which is what createTikTokStyleCaptions() expects.
Whisper weights are MIT-licensed; faster-whisper is MIT.
"""
import json
import sys
import time

from faster_whisper import WhisperModel


def main() -> None:
    wav, out, model_name, device, compute_type = sys.argv[1:6]
    t0 = time.time()
    model = WhisperModel(model_name, device=device, compute_type=compute_type)
    segments, info = model.transcribe(wav, language="en", word_timestamps=True, vad_filter=False)
    captions = []
    for seg in segments:
        for w in seg.words or []:
            start, end = round(w.start * 1000), round(w.end * 1000)
            captions.append({
                "text": w.word,
                "startMs": start,
                "endMs": end,
                "timestampMs": round((start + end) / 2),
                "confidence": round(float(w.probability), 3),
            })
    with open(out, "w", encoding="utf-8") as f:
        json.dump(captions, f, indent=2)
    print(f"words={len(captions)} audio_seconds={info.duration:.2f} "
          f"model={model_name} device={device} compute_type={compute_type} "
          f"seconds={time.time() - t0:.1f}", flush=True)


if __name__ == "__main__":
    main()
