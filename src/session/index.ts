import type { MicCapture, AudioChunk } from "../capture/index.js";
import type { SpeechToText, NarrationBuffer } from "../stt/index.js";
import type { TvCapture, ChartContext } from "../tv/index.js";
import type { Trigger, MarkEvent } from "../trigger/index.js";
import type { JournalEntry, SessionMeta, PriceSize } from "../journal/index.js";
import {
  resolveSessionPaths,
  initSessionFile,
  appendEntry,
  finalizeSessionFile,
  rewriteSessionFile,
  type SessionPaths,
} from "../journal/index.js";
import type { Enricher } from "../enrich/index.js";

export interface SessionDeps {
  capture: MicCapture;
  stt: SpeechToText;
  narration: NarrationBuffer;
  tv: TvCapture;
  trigger: Trigger;
  enricher?: Enricher;
}

export interface SessionOptions {
  baseDir: string;
  meta: SessionMeta;
  narrationWindowSeconds: number;
}

export interface Session {
  start(): Promise<void>;
  mark(event: MarkEvent): Promise<JournalEntry>;
  end(pnl?: string): Promise<void>;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatClock(ms: number): string {
  const d = new Date(ms);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function fileBaseFor(at: number, symbol?: string): string {
  const d = new Date(at);
  const stamp = `${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
  const sym = symbol ? symbol.toLowerCase().replace(/[^a-z0-9]+/g, "") : "";
  return sym ? `${stamp}-${sym}` : stamp;
}

export function createSession(
  deps: SessionDeps,
  options: SessionOptions,
): Session {
  const { capture, stt, narration, tv, trigger, enricher } = deps;
  const windowSeconds = options.narrationWindowSeconds;
  const paths: SessionPaths = resolveSessionPaths(options.baseDir, options.meta);

  let started = false;
  let ended = false;
  let tradeCount = 0;
  let markQueue: Promise<unknown> = Promise.resolve();
  const entries: JournalEntry[] = [];

  async function handleChunk(chunk: AudioChunk): Promise<void> {
    const transcript = await stt.transcribeChunks([chunk]);
    if (!transcript.text) return;
    narration.push(transcript);
    trigger.feed(transcript.text, transcript.endMs);
  }

  async function mark(event: MarkEvent): Promise<JournalEntry> {
    const context: ChartContext = await tv
      .getContext()
      .catch((): ChartContext => ({}));
    const symbol = context.symbol;
    const shot = await tv.captureScreenshot(fileBaseFor(event.at, symbol));
    const narrationText = narration.recent(windowSeconds);

    const priceSize: PriceSize | undefined =
      context.price !== undefined ? { price: context.price } : undefined;

    const entry: JournalEntry = {
      time: formatClock(event.at),
      timezone: options.meta.timezone,
      narration: narrationText,
      imagePath: shot.imagePath,
    };
    if (symbol) entry.symbol = symbol;
    if (event.tag) entry.tag = event.tag;
    if (priceSize) entry.priceSize = priceSize;

    await appendEntry(paths, entry);
    entries.push(entry);
    tradeCount += 1;
    return entry;
  }

  function queueMark(event: MarkEvent): void {
    markQueue = markQueue.then(() => mark(event)).catch(() => undefined);
  }

  async function start(): Promise<void> {
    if (started) return;
    started = true;
    await initSessionFile(paths, options.meta);
    trigger.onMark(queueMark);
    capture.onChunk((chunk) => {
      markQueue = markQueue.then(() => handleChunk(chunk)).catch(() => undefined);
    });
    await trigger.start();
    await capture.start();
  }

  async function end(pnl?: string): Promise<void> {
    if (ended) return;
    ended = true;
    await capture.stop().catch(() => undefined);
    await trigger.stop().catch(() => undefined);
    await markQueue.catch(() => undefined);

    if (enricher?.enabled) {
      const enriched = await enricher
        .enrich({ entries, ...(pnl ? { pnl } : {}) })
        .catch(() => null);
      if (enriched) {
        enriched.entries.forEach((result, i) => {
          const entry = entries[i];
          if (!entry) return;
          if (result.prose && result.prose !== entry.narration) {
            entry.prose = result.prose;
          }
          if (
            result.tags.thesis ||
            result.tags.risk ||
            result.tags.emotion
          ) {
            entry.tags = result.tags;
          }
        });
        await rewriteSessionFile(paths, options.meta, entries, {
          tradeCount,
          ...(pnl ? { pnl } : {}),
          ...(enriched.summary ? { llmSummary: enriched.summary } : {}),
        });
        return;
      }
    }

    await finalizeSessionFile(paths, {
      tradeCount,
      ...(pnl ? { pnl } : {}),
    });
  }

  return { start, mark, end };
}

export const createSessionController = createSession;
