# jarvis-journal

Voice-narrated automated trade journaling for active traders.

You talk while you trade. jarvis-journal listens to your mic, transcribes what you
say, and when you mark a trade (hotkey or spoken command) it captures a screenshot
of your TradingView chart and bundles your recent narration into a clean journal
entry. The output is human-readable notes (markdown + images) you review later:
thesis, entry/exit, what you saw, how you felt, what you would do differently.

Most traders never journal because doing it by hand mid-session is friction.
Narrating out loud is zero friction. This turns the talking into the journal.

## How it works

1. Start a session. The mic listens (continuous with voice-activity detection, or
   push-to-talk).
2. You narrate naturally: "scaling into NQ here, reclaim of the overnight low, risk
   is the 23k handle, sizing half."
3. You mark a trade with a hotkey or a spoken trigger ("mark trade", "log this"),
   optionally tagging it `entry` / `add` / `trim` / `exit`.
4. On a mark, the tool captures the current chart screenshot, grabs the rolling
   buffer of recent transcribed narration, stamps the time, and (when available)
   reads the symbol and price.
5. It assembles a journal entry and appends it to the session's markdown file with
   the screenshot embedded.
6. End the session to get a complete dated journal: per-trade entries plus a session
   summary. Turn on the optional LLM enrich pass to clean the prose, add light tags,
   and write the summary.

## Try it in 30 seconds (no mic, no ffmpeg, no LLM)

```sh
npm install
npm run demo
```

This builds the project and writes a sample journal under `demo-out/` from a few
stubbed entries plus placeholder chart images, so you can see the exact output format
before wiring up your mic and Whisper.

## Setup (live use)

### 1. Node

Node 18+ (for the built-in global `fetch` used by the optional enrich pass) and npm.

```sh
npm install
npm run build
```

### 2. Local Whisper (speech-to-text)

Transcription runs locally and offline through `whisper-cli` from
[whisper.cpp](https://github.com/ggerganov/whisper.cpp).

- Build or install `whisper.cpp` so `whisper-cli` (`whisper-cli.exe` on Windows) is
  available. Put it on your `PATH` or point `JOURNAL_WHISPER_BIN` at it.
- Download a ggml model, e.g. `ggml-base.en.bin`, and point `JOURNAL_WHISPER_MODEL`
  at the file. The `base.en` model is a good speed/quality starting point.

### 3. ffmpeg (microphone capture)

Live mic capture uses `ffmpeg`. Install it and put it on your `PATH`, or set
`JOURNAL_FFMPEG_BIN`. You also need to tell ffmpeg which input device to record.

List your devices, then set `JOURNAL_MIC_DEVICE`:

| OS | Format | List devices | Example `JOURNAL_MIC_DEVICE` |
| --- | --- | --- | --- |
| Windows | `dshow` | `ffmpeg -list_devices true -f dshow -i dummy` | `audio=Microphone (Realtek Audio)` |
| macOS | `avfoundation` | `ffmpeg -f avfoundation -list_devices true -i ""` | `:0` |
| Linux | `alsa` | `arecord -l` | `default` or `hw:0` |

Leave `JOURNAL_MIC_DEVICE` blank to use the per-OS default device.

### 4. Configuration

Copy `.env.example` to `.env` and fill in the values (or export the variables in your
shell). All variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `JOURNAL_WHISPER_BIN` | `whisper-cli` | Path to the `whisper-cli` binary. |
| `JOURNAL_WHISPER_MODEL` | `models/ggml-base.en.bin` | Path to the ggml Whisper model file. |
| `JOURNAL_WHISPER_LANG` | `en` | Transcription language. |
| `JOURNAL_FFMPEG_BIN` | `ffmpeg` | Path to the `ffmpeg` binary. |
| `JOURNAL_MIC_DEVICE` | per-OS default | ffmpeg input device (see table above). |
| `JOURNAL_MIC_FORMAT` | per-OS (`dshow`/`avfoundation`/`alsa`) | ffmpeg input format override. |
| `JOURNAL_ENRICH` | `false` | Turn the optional LLM enrich pass on (`1`/`true`/`yes`/`on`). |
| `JOURNAL_LLM_BASE_URL` | `https://api.openai.com/v1` | OpenAI-compatible endpoint base URL. |
| `JOURNAL_LLM_API_KEY` | (unset) | API key for the endpoint. Blank is fine for keyless local servers. |
| `JOURNAL_LLM_MODEL` | `gpt-4o-mini` | Model name as the endpoint expects it. |

## The mark workflow

A "mark" is the moment you tell the tool to log a trade. Two ways to fire one:

- **Hotkey:** press `m` in the terminal running the session (default; configurable).
  The keypress listener reads the terminal's stdin, so that terminal must have focus.
- **Spoken command:** say a trigger phrase and the transcriber picks it up:
  - `mark trade`, `log this`, `log trade` — a plain mark, no tag.
  - `entry`, `entering`, `got in` — tags the mark `entry`.
  - `add`, `adding`, `scale in`, `scaling in` — tags it `add`.
  - `trim`, `scaling out`, `taking some off` — tags it `trim`.
  - `exit`, `close`, `closed` — tags it `exit`.

On a mark, the current narration window (the last N seconds of transcript) becomes
the entry's narration, the chart is screenshotted, and the entry is appended to the
session file.

## Output layout

```
journal/
  2026-06-14/
    session-0930.md
    images/
      094217-nq.png
```

A sample rendered entry (this is what `npm run demo` produces):

```
## 09:42 ET — NQ — entry (long)
![chart](images/0942-nq.png)
**Narration:** scaling into NQ here on the reclaim of the overnight low, risk is the 23k handle, sizing half for now
**Price/size:** 23010 / 2 contracts  **Notes:**
```

With enrich on, the entry keeps the raw narration and adds tidy prose plus light tags:

```
## 09:42 ET — NQ — entry (long)
![chart](images/0942-nq.png)
Scaled into NQ on the reclaim of the overnight low, half size, with the 23k handle as risk.
**Narration (raw):** scaling into NQ here on the reclaim of the overnight low, risk is the 23k handle, sizing half for now
*Thesis:* reclaim of the overnight low
*Risk:* the 23k handle
**Price/size:** 23010 / 2 contracts  **Notes:**
```

The session file opens with a dated header and closes with a footer: trade count, a
rough P&L line if you state one, and the LLM summary when enrich is enabled.

## Optional LLM enrich

Off by default. With no key and `JOURNAL_ENRICH` unset, sessions write the raw
narration and run with zero network calls. Turn it on to post-process a finished
session: clean each entry's narration into tidy prose, infer light `thesis` / `risk`
/ `emotion` tags without inventing facts, and generate a short session summary.

It talks to any OpenAI-compatible `/chat/completions` endpoint over the built-in
`fetch`, so there is no vendor SDK dependency. It works against OpenAI as well as
local servers such as Ollama (`http://127.0.0.1:11434/v1`) or LM Studio
(`http://127.0.0.1:1234/v1`). Set `JOURNAL_ENRICH=true`, `JOURNAL_LLM_BASE_URL`,
`JOURNAL_LLM_MODEL`, and (for hosted endpoints) `JOURNAL_LLM_API_KEY`. If the enrich
call fails, the session falls back to writing the raw journal so a trade is never
lost.

## Architecture (units)

Each unit lives under `src/` and is isolated behind an interface so platform-specific
pieces (Windows-first today) can be swapped for macOS/Linux later.

| Unit | Path | Responsibility |
| --- | --- | --- |
| capture | `src/capture/` | Mic record via ffmpeg; rolling audio buffer in WAV chunks. |
| stt | `src/stt/` | Transcription. Local Whisper (`whisper-cli`) by default, offline and free; pluggable for cloud STT. |
| tv | `src/tv/` | TradingView screenshot + context. Path A (future): TradingView Desktop over CDP. Path B (default): OS screen capture via `screenshot-desktop`. |
| journal | `src/journal/` | Entry model + markdown writer. Embeds screenshots and structures fields (time, symbol, side, tag, narration, prose, tags, optional price/size, notes). |
| trigger | `src/trigger/` | Hotkey listener + spoken-command detector. |
| session | `src/session/` | Orchestrator. Start/stop, holds the narration ring buffer, routes a mark into screenshot + transcript slice + journal entry, runs enrich on end. |
| enrich | `src/enrich/` | Optional LLM pass over a finished session: prose, tags, summary. |

## Tech

- Node + TypeScript, ES2022, `NodeNext` modules, strict mode.
- Local Whisper for speech-to-text (runs offline).
- Windows-first for the screenshot and capture layers; both sit behind interfaces so
  other platforms can be added without touching the rest of the app.
- Minimal dependencies for open-source friendliness; the enrich pass uses the runtime
  `fetch` with no vendor SDK.

## Development

```sh
npm install
npm run typecheck   # tsc --noEmit
npm run build       # tsc -> dist/
npm run demo        # build + write a sample journal to demo-out/
```

## Limitations

- **Live mic needs ffmpeg and a microphone.** The capture unit shells out to ffmpeg;
  it is the one part that cannot run without hardware and external tooling. The demo
  sidesteps this entirely.
- **Symbol and price are empty until a TradingView context source lands.** The default
  screen-capture backend takes the screenshot but has no cheap way to read the live
  symbol/price. A TradingView Desktop CDP context source (the planned Path A) would
  fill these in; until then those fields stay blank.
- **Global hotkey is terminal-scoped.** The hotkey is read from the session terminal's
  stdin, so that terminal must be focused. A true OS-wide global hotkey needs a native
  module and is intentionally left out of the open-source default.
- **Enrich is optional and off by default.** No key, no network calls; you get the raw
  journal.

## License

MIT. See [LICENSE](LICENSE).
