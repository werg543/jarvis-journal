import { EventEmitter } from "node:events";
import type { TradeTag } from "../journal/index.js";
import { createKeypressListener } from "./keypress.js";
import { detectCommand } from "./detect.js";

export { detectCommand } from "./detect.js";
export type { DetectResult } from "./detect.js";

export interface MarkEvent {
  source: "hotkey" | "speech";
  tag?: TradeTag;
  at: number;
}

export interface TriggerOptions {
  hotkey?: string;
  enableHotkey?: boolean;
  enableSpeech?: boolean;
}

export interface Trigger {
  start(): Promise<void>;
  stop(): Promise<void>;
  onMark(handler: (event: MarkEvent) => void): void;
  feed(text: string, at?: number): void;
}

const DEFAULT_HOTKEY = "m";

// Future enhancement: a true GLOBAL hotkey that fires even when this app is not
// the focused window. The keypress path here reads process.stdin in raw mode, so
// it only works while the terminal running the session has focus. A global hook
// needs a native module (e.g. iohook / a Windows RegisterHotKey or RAW input
// addon). That pulls in a compiled dependency, so it is intentionally left out
// of the open-source default; wire it behind this same Trigger interface when added.

export function createTrigger(options: TriggerOptions = {}): Trigger {
  const emitter = new EventEmitter();
  const hotkey = options.hotkey ?? DEFAULT_HOTKEY;
  const enableHotkey = options.enableHotkey ?? true;
  const enableSpeech = options.enableSpeech ?? true;

  const keypress = enableHotkey
    ? createKeypressListener(hotkey, () => {
        emit({ source: "hotkey", at: Date.now() });
      })
    : null;

  function emit(event: MarkEvent): void {
    emitter.emit("mark", event);
  }

  async function start(): Promise<void> {
    keypress?.start();
  }

  async function stop(): Promise<void> {
    keypress?.stop();
    emitter.removeAllListeners("mark");
  }

  function onMark(handler: (event: MarkEvent) => void): void {
    emitter.on("mark", handler);
  }

  function feed(text: string, at: number = Date.now()): void {
    if (!enableSpeech) return;
    const result = detectCommand(text);
    if (!result.mark) return;
    emit(
      result.tag
        ? { source: "speech", tag: result.tag, at }
        : { source: "speech", at },
    );
  }

  return { start, stop, onMark, feed };
}
