export interface AudioChunk {
  pcm: Buffer;
  startMs: number;
  durationMs: number;
  wavPath?: string;
  wallClockMs?: number;
}

export interface CaptureOptions {
  sampleRate: number;
  channels: number;
  bufferSeconds: number;
  mode: "continuous" | "push-to-talk";
  chunkSeconds?: number;
  ffmpegBin?: string;
  device?: string;
  inputFormat?: string;
}

export interface MicCapture {
  start(): Promise<void>;
  stop(): Promise<void>;
  getRecentBuffer(seconds: number): AudioChunk[];
  onChunk(handler: (chunk: AudioChunk) => void): void;
}
