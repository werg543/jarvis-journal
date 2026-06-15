export type { AudioChunk, CaptureOptions, MicCapture } from "./types.js";

import type { CaptureOptions, MicCapture } from "./types.js";
import { createFfmpegCapture } from "./ffmpeg.js";

export { createFfmpegCapture } from "./ffmpeg.js";

// Live mic capture needs ffmpeg on PATH (or JOURNAL_FFMPEG_BIN) and a working
// microphone, so this unit is the one part that cannot be unit-tested here.
// It records via ffmpeg (spawn) into rolling WAV chunks under a temp dir.
//
// Configure with env vars:
//   JOURNAL_FFMPEG_BIN  ffmpeg binary (default "ffmpeg")
//   JOURNAL_MIC_DEVICE  input device; OS examples below
//   JOURNAL_MIC_FORMAT  ffmpeg input format (default per-OS: dshow/avfoundation/alsa)
//
// Device examples:
//   Windows (dshow):     JOURNAL_MIC_DEVICE='audio=Microphone (Realtek Audio)'
//                        (list with: ffmpeg -list_devices true -f dshow -i dummy)
//   macOS (avfoundation):JOURNAL_MIC_DEVICE=':0'
//                        (list with: ffmpeg -f avfoundation -list_devices true -i "")
//   Linux (alsa):        JOURNAL_MIC_DEVICE='default'  (or 'hw:0')
export function createMicCapture(
  options: Partial<CaptureOptions> = {},
): MicCapture {
  return createFfmpegCapture(options);
}
