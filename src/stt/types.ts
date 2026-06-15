import type { AudioChunk } from "../capture/index.js";

export interface Transcript {
  text: string;
  startMs: number;
  endMs: number;
}

export interface SttOptions {
  model: string;
  language?: string;
  binaryPath?: string;
}

export interface SpeechToText {
  transcribe(wavPath: string): Promise<string>;
  transcribeChunks(chunks: AudioChunk[]): Promise<Transcript>;
}

export interface NarrationBuffer {
  add(text: string, at?: number): void;
  push(transcript: Transcript): void;
  recent(seconds: number): string;
  recentSegments(seconds: number): Transcript[];
  clear(): void;
}
