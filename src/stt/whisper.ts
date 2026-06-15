import { spawn } from "node:child_process";
import { writeFile, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AudioChunk } from "../capture/index.js";
import type { SpeechToText, SttOptions, Transcript } from "./types.js";

const DEFAULT_BIN =
  process.platform === "win32" ? "whisper-cli.exe" : "whisper-cli";
const DEFAULT_MODEL = "models/ggml-base.en.bin";
const DEFAULT_LANGUAGE = "en";
const DEFAULT_SAMPLE_RATE = 16000;
const DEFAULT_CHANNELS = 1;

export function resolveSttOptions(
  options?: Partial<SttOptions>,
): Required<Pick<SttOptions, "model" | "binaryPath">> &
  Pick<SttOptions, "language"> {
  const binaryPath =
    options?.binaryPath ?? process.env.JOURNAL_WHISPER_BIN ?? DEFAULT_BIN;
  const model =
    options?.model ?? process.env.JOURNAL_WHISPER_MODEL ?? DEFAULT_MODEL;
  const language =
    options?.language ?? process.env.JOURNAL_WHISPER_LANG ?? DEFAULT_LANGUAGE;
  return { binaryPath, model, language };
}

function runWhisper(
  binaryPath: string,
  model: string,
  language: string,
  wavPath: string,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn(
      binaryPath,
      ["-m", model, "-f", wavPath, "-nt", "-np", "-l", language],
      { windowsHide: true },
    );
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += String(d)));
    p.stderr.on("data", (d) => (err += String(d)));
    p.on("error", reject);
    p.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(`whisper failed (${code}): ${err.trim()}`));
        return;
      }
      resolve(out.replace(/\s+/g, " ").trim());
    });
  });
}

function encodeWav(
  pcm: Buffer,
  sampleRate: number,
  channels: number,
): Buffer {
  const bitsPerSample = 16;
  const blockAlign = (channels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36, "ascii");
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

export function createWhisperStt(options?: Partial<SttOptions>): SpeechToText {
  const { binaryPath, model, language } = resolveSttOptions(options);
  const lang = language ?? DEFAULT_LANGUAGE;

  async function transcribe(wavPath: string): Promise<string> {
    return runWhisper(binaryPath, model, lang, wavPath);
  }

  async function transcribeChunks(
    chunks: AudioChunk[],
  ): Promise<Transcript> {
    if (chunks.length === 0) {
      return { text: "", startMs: 0, endMs: 0 };
    }
    const sorted = [...chunks].sort((a, b) => a.startMs - b.startMs);
    const first = sorted[0]!;
    const last = sorted[sorted.length - 1]!;
    const pcm = Buffer.concat(sorted.map((c) => c.pcm));
    const wavPath = join(tmpdir(), `jarvis-journal-stt-${Date.now()}.wav`);
    const wav = encodeWav(pcm, DEFAULT_SAMPLE_RATE, DEFAULT_CHANNELS);
    await writeFile(wavPath, wav);
    try {
      const text = await runWhisper(binaryPath, model, lang, wavPath);
      return {
        text,
        startMs: first.startMs,
        endMs: last.startMs + last.durationMs,
      };
    } finally {
      void unlink(wavPath).catch(() => undefined);
    }
  }

  return { transcribe, transcribeChunks };
}
