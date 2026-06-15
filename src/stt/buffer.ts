import type { NarrationBuffer, Transcript } from "./types.js";

export const DEFAULT_WINDOW_SECONDS = 120;

interface Segment {
  text: string;
  at: number;
}

export function createNarrationBuffer(
  windowSeconds: number = DEFAULT_WINDOW_SECONDS,
): NarrationBuffer {
  let segments: Segment[] = [];

  function latest(): number {
    if (segments.length === 0) return Date.now();
    return segments[segments.length - 1]!.at;
  }

  function prune(now: number): void {
    const cutoff = now - windowSeconds * 1000;
    segments = segments.filter((s) => s.at >= cutoff);
  }

  function add(text: string, at: number = Date.now()): void {
    const clean = text.trim();
    if (!clean) return;
    segments.push({ text: clean, at });
    segments.sort((a, b) => a.at - b.at);
    prune(latest());
  }

  function push(transcript: Transcript): void {
    add(transcript.text, transcript.endMs);
  }

  function within(seconds: number): Segment[] {
    const now = latest();
    prune(now);
    const cutoff = now - seconds * 1000;
    return segments.filter((s) => s.at >= cutoff);
  }

  function recent(seconds: number): string {
    return within(seconds)
      .map((s) => s.text)
      .join(" ")
      .trim();
  }

  function recentSegments(seconds: number): Transcript[] {
    return within(seconds).map((s) => ({
      text: s.text,
      startMs: s.at,
      endMs: s.at,
    }));
  }

  function clear(): void {
    segments = [];
  }

  return { add, push, recent, recentSegments, clear };
}
