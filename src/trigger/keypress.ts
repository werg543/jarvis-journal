import { emitKeypressEvents } from "node:readline";

export interface KeypressListener {
  start(): void;
  stop(): void;
}

interface KeyInfo {
  sequence?: string;
  name?: string;
  ctrl?: boolean;
}

export function createKeypressListener(
  hotkey: string,
  onHotkey: () => void,
): KeypressListener {
  const target = hotkey.toLowerCase();
  const input = process.stdin;
  let active = false;

  function handler(str: string | undefined, key: KeyInfo | undefined): void {
    if (key?.ctrl && key.name === "c") {
      stop();
      process.exit(0);
    }
    const pressed = (key?.name ?? str ?? "").toLowerCase();
    if (pressed === target) onHotkey();
  }

  function start(): void {
    if (active) return;
    if (!input.isTTY) {
      throw new Error(
        "trigger: keypress hotkey requires an interactive TTY (stdin is not a TTY)",
      );
    }
    emitKeypressEvents(input);
    input.setRawMode(true);
    input.resume();
    input.on("keypress", handler);
    active = true;
  }

  function stop(): void {
    if (!active) return;
    input.off("keypress", handler);
    if (input.isTTY) input.setRawMode(false);
    input.pause();
    active = false;
  }

  return { start, stop };
}
