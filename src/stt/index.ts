export type {
  Transcript,
  SttOptions,
  SpeechToText,
  NarrationBuffer,
} from "./types.js";

import type { SpeechToText, SttOptions } from "./types.js";
import { createWhisperStt, resolveSttOptions } from "./whisper.js";

export { createWhisperStt, resolveSttOptions } from "./whisper.js";
export { createNarrationBuffer, DEFAULT_WINDOW_SECONDS } from "./buffer.js";

export function createSpeechToText(
  options?: Partial<SttOptions>,
): SpeechToText {
  return createWhisperStt(options);
}
