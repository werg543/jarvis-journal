import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { mkdir, mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AudioChunk, CaptureOptions, MicCapture } from "./types.js";

const DEFAULT_BIN = "ffmpeg";

function resolveBin(options: Partial<CaptureOptions>): string {
  return options.ffmpegBin ?? process.env.JOURNAL_FFMPEG_BIN ?? DEFAULT_BIN;
}

function resolveInput(options: Partial<CaptureOptions>): {
  format: string;
  device: string;
} {
  const device = options.device ?? process.env.JOURNAL_MIC_DEVICE;
  if (device) {
    const format =
      options.inputFormat ??
      process.env.JOURNAL_MIC_FORMAT ??
      defaultFormatForPlatform();
    return { format, device };
  }
  const format = options.inputFormat ?? defaultFormatForPlatform();
  return { format, device: defaultDeviceForPlatform() };
}

function defaultFormatForPlatform(): string {
  if (process.platform === "win32") return "dshow";
  if (process.platform === "darwin") return "avfoundation";
  return "alsa";
}

function defaultDeviceForPlatform(): string {
  if (process.platform === "darwin") return ":0";
  return "default";
}

function encodeWav(pcm: Buffer, sampleRate: number, channels: number): Buffer {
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

export function createFfmpegCapture(
  options: Partial<CaptureOptions> = {},
): MicCapture {
  const sampleRate = options.sampleRate ?? 16000;
  const channels = options.channels ?? 1;
  const bufferSeconds = options.bufferSeconds ?? 120;
  const chunkSeconds = options.chunkSeconds ?? 5;
  const bytesPerSample = 2;
  const bytesPerChunk = sampleRate * channels * bytesPerSample * chunkSeconds;

  const bin = resolveBin(options);
  const input = resolveInput(options);

  const chunkHandlers: Array<(chunk: AudioChunk) => void> = [];
  const recent: AudioChunk[] = [];
  let pending = Buffer.alloc(0);
  let chunkIndex = 0;
  let startWallMs = 0;
  let proc: ChildProcessWithoutNullStreams | null = null;
  let tempDir = "";
  let stderr = "";

  function pruneRecent(): void {
    const limit = bufferSeconds * 1000;
    if (recent.length === 0) return;
    const newest = recent[recent.length - 1]!;
    const cutoff = newest.startMs + newest.durationMs - limit;
    while (recent.length > 0 && recent[0]!.startMs < cutoff) {
      recent.shift();
    }
  }

  async function emitChunk(pcm: Buffer): Promise<void> {
    const startMs = chunkIndex * chunkSeconds * 1000;
    const durationMs = (pcm.length / (sampleRate * channels * bytesPerSample)) * 1000;
    const wavPath = join(tempDir, `chunk-${String(chunkIndex).padStart(6, "0")}.wav`);
    chunkIndex += 1;
    const chunk: AudioChunk = {
      pcm,
      wavPath,
      startMs,
      durationMs,
      wallClockMs: startWallMs + startMs,
    };
    try {
      await writeFile(wavPath, encodeWav(pcm, sampleRate, channels));
    } catch {
      return;
    }
    recent.push(chunk);
    pruneRecent();
    for (const handler of chunkHandlers) {
      handler(chunk);
    }
  }

  function onData(data: Buffer): void {
    pending = Buffer.concat([pending, data]);
    while (pending.length >= bytesPerChunk) {
      const slice = pending.subarray(0, bytesPerChunk);
      pending = pending.subarray(bytesPerChunk);
      void emitChunk(Buffer.from(slice));
    }
  }

  async function start(): Promise<void> {
    if (proc) return;
    tempDir = await mkdtemp(join(tmpdir(), "jarvis-journal-cap-"));
    await mkdir(tempDir, { recursive: true });
    startWallMs = Date.now();
    const args = [
      "-hide_banner",
      "-loglevel",
      "error",
      "-f",
      input.format,
      "-i",
      input.device,
      "-ac",
      String(channels),
      "-ar",
      String(sampleRate),
      "-f",
      "s16le",
      "-acodec",
      "pcm_s16le",
      "pipe:1",
    ];
    const child = spawn(bin, args, { windowsHide: true });
    proc = child;
    child.stdout.on("data", onData);
    child.stderr.on("data", (d) => {
      stderr += String(d);
    });
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const onSpawn = (): void => {
        if (settled) return;
        settled = true;
        resolve();
      };
      const onError = (err: Error): void => {
        if (settled) return;
        settled = true;
        proc = null;
        reject(
          new Error(
            `capture: failed to start ffmpeg "${bin}" (${err.message}). ` +
              "Install ffmpeg and set JOURNAL_FFMPEG_BIN / JOURNAL_MIC_DEVICE.",
          ),
        );
      };
      const onEarlyExit = (code: number | null): void => {
        if (settled) return;
        settled = true;
        proc = null;
        reject(
          new Error(
            `capture: ffmpeg exited early (${code}): ${stderr.trim()}`,
          ),
        );
      };
      child.once("spawn", onSpawn);
      child.once("error", onError);
      child.once("exit", onEarlyExit);
      setTimeout(() => {
        child.off("exit", onEarlyExit);
        onSpawn();
      }, 300);
    });
  }

  async function stop(): Promise<void> {
    const child = proc;
    proc = null;
    if (child) {
      await new Promise<void>((resolve) => {
        child.once("close", () => resolve());
        child.once("error", () => resolve());
        child.kill("SIGTERM");
        setTimeout(() => {
          child.kill("SIGKILL");
          resolve();
        }, 1500);
      });
    }
    pending = Buffer.alloc(0);
    if (tempDir) {
      await rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
      tempDir = "";
    }
  }

  function getRecentBuffer(seconds: number): AudioChunk[] {
    if (recent.length === 0) return [];
    const newest = recent[recent.length - 1]!;
    const cutoff = newest.startMs + newest.durationMs - seconds * 1000;
    return recent.filter((c) => c.startMs >= cutoff);
  }

  function onChunk(handler: (chunk: AudioChunk) => void): void {
    chunkHandlers.push(handler);
  }

  return { start, stop, getRecentBuffer, onChunk };
}
