# jarvis-journal — voice-narrated automated trade journaling

Status: spec (2026-06-14). To be OPEN-SOURCED (sir noted). Build locally; do not publish/push public without sir's go.

## What it is
You talk while you trade. The tool listens to your mic, transcribes what you say, and when you mark a trade (voice command or hotkey) it captures a screenshot of your TradingView chart and bundles your narration into a clean journal entry. Output is human-readable notes (markdown + images) the trader reviews later: thesis, entry/exit, what you saw, how you felt, what you'd do differently.

The pitch: most traders never journal because doing it by hand mid-session is friction. Narrating out loud is zero friction. This turns the talking into the journal.

## Users / framing
Generic, single-user desktop tool for retail/active traders on TradingView. No sir-specific creds or data in the repo. Clean, documented, MIT-style.

## Core flow
1. Start a session. Mic listens (continuous with VAD, or push-to-talk).
2. Trader narrates naturally ("scaling into NQ here, reclaim of the overnight low, risk is the 23k handle...").
3. Trader marks a trade: a hotkey or a spoken trigger ("mark trade" / "log this"). Optionally tags it (entry / add / trim / exit).
4. On mark: capture the current TradingView chart screenshot + grab the rolling buffer of recent transcribed narration (last N seconds) + a timestamp + (if available) the symbol/price.
5. Assemble a journal entry and append to the session's markdown file, with the screenshot embedded.
6. End session → a complete dated journal: per-trade entries + a session summary.

## Architecture (units)
- **capture/mic** — mic record + VAD; rolling audio buffer.
- **stt** — transcription. Reuse local Whisper (whisper-cli, as in jarvis-app `voice.ts`) so it runs offline and free. Pluggable (cloud STT optional).
- **tv** — TradingView screenshot + context. Two paths: (a) TradingView Desktop over CDP (reuse the pattern behind the `tradingview` MCP: `capture_screenshot`, `quote_get`, chart state); (b) fallback = OS screen-capture of the chart window (.NET CopyFromScreen on Windows). v1 targets the CDP path, screen-capture fallback.
- **journal** — entry model + markdown writer; embeds screenshots, structures fields (time, symbol, side, tag, narration, optional price/size, free notes).
- **trigger** — hotkey listener + spoken-command detector ("mark trade", "log this", "exit"). 
- **session** — orchestrates: start/stop, holds the narration ring buffer, routes a mark → screenshot + transcript slice → journal entry.
- **(later) enrich** — optional LLM pass to clean the narration into prose, extract thesis/risk/emotion tags, and write the session summary.

## Output
`journal/YYYY-MM-DD/session-HHMM.md` + `images/`. Each entry:
```
## 09:42 ET — NQ — entry (add)
![chart](images/0942-nq.png)
**Narration:** scaling into NQ on the reclaim of the overnight low, risk is the 23k handle, sizing half.
**Price/size:** (auto if available)  **Notes:** (optional)
```
Session footer: trade count, a rough P&L line if the trader states it, and the LLM summary (when enrich is on).

## Tech
Node + TypeScript (matches the JARVIS ecosystem; easy to package). Local Whisper for STT (documented setup). Windows-first (CDP + .NET capture); keep the screenshot + STT layers behind interfaces so macOS/Linux can be added. Minimal deps for open-source friendliness.

## Build order
1. Scaffold (package.json, TS, folders per the units above) + README.
2. `journal` model + markdown writer (pure, testable).
3. `tv` screenshot (CDP path; screen-capture fallback).
4. `stt` wrapper around whisper-cli + a rolling narration buffer.
5. `trigger` (hotkey first, spoken-command second).
6. `session` orchestration → end-to-end: mark → screenshot + transcript → entry.
7. `enrich` LLM pass (optional, off by default for a no-key first run).
8. README + demo + license. THEN stage for sir to open-source (do not push public unsupervised).

## Open questions (decide with best judgment during build; do not block on sir)
- Mark mechanism v1: hotkey is most reliable; add spoken "mark trade" as soon as the STT loop is stable.
- Trade auto-detection (reading fills from the broker) is a v2; v1 is trader-marked.
