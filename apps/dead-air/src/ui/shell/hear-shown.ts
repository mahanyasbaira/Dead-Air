/**
 * What the Hear it screen prints for the bytes (consoles 1.2, 3.3, design
 * Property 17). Pure, no DOM.
 *
 * - `heard`: the result's own line, with its undecodable positions marked.
 * - `failed`: the bytes decoded before the run failed passed no checksum, so
 *   every one is marked unreadable; nothing is shown as if it were readable.
 * - no result yet: the bytes so far, or none under reduced motion (the
 *   characters then appear at once with the result).
 */
import type { HearItResult } from "../../transport/hear-it-types";
import { toPrintLine } from "../consoles/booth/garbled";
import type { PrintLine } from "./types";

export function hearItShown(result: HearItResult | null, bytes: Uint8Array, reducedMotion: boolean): PrintLine {
  if (result?.kind === "heard") return toPrintLine(result.payload, result.undecodable);
  if (result?.kind === "failed") return toPrintLine(bytes, Array.from({ length: bytes.length }, (_, i) => i));
  return toPrintLine(reducedMotion ? new Uint8Array(0) : bytes);
}
