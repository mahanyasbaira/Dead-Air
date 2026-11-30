/**
 * The console's level strip (consoles 3.7). Subscribes to the transport's level
 * readings itself, so a reading every 20 ms redraws only this strip and not the
 * whole run. The window is cleared each time the line goes quiet. `named` is
 * false where the console already prints the line state (the Booth).
 */
import { useEffect, useState } from "react";
import type { LevelReading, Transport } from "../../transport/types";
import { LevelStrip, pushReading } from "../fx/waterfall";
export interface ConsoleLevelProps {
  transport: Pick<Transport, "onLevel">;
  /** "sending", "receiving", or null when the line is quiet. */
  busy: "sending" | "receiving" | null;
  reducedMotion: boolean;
  /** False where the line state is printed beside the strip. Default true. */
  named?: boolean;
}
export function ConsoleLevel({ transport, busy, reducedMotion, named = true }: ConsoleLevelProps) {
  const [readings, setReadings] = useState<LevelReading[]>([]);
  useEffect(() => transport.onLevel?.((r) => setReadings((w) => pushReading(w, r))), [transport]);
  useEffect(() => {
    if (!busy) setReadings([]);
  }, [busy]);
  return (
    <LevelStrip
      readings={readings}
      label={busy ? `Line: ${busy}` : "Line: quiet"}
      visible={busy !== null}
      reducedMotion={reducedMotion}
      named={named}
    />
  );
}
