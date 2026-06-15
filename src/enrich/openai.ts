import type { JournalEntry } from "../journal/index.js";
import type {
  EnrichConfig,
  EnrichResult,
  EnrichedEntry,
  Enricher,
  EntryTags,
  SessionEnrichInput,
} from "./types.js";

const DEFAULT_TIMEOUT_MS = 30000;

interface ChatMessage {
  role: "system" | "user";
  content: string;
}

interface ChatResponse {
  choices?: Array<{ message?: { content?: string } }>;
}

const SYSTEM_PROMPT =
  "You are a trade-journaling assistant. You clean a trader's raw, " +
  "spoken-aloud narration into tidy prose and infer light tags. Strict rules: " +
  "do NOT invent facts, prices, symbols, sizes, or events the trader did not " +
  "say. Keep the trader's own meaning. If a tag cannot be inferred from the " +
  "narration, leave it empty. Reply with JSON only, no prose outside the JSON.";

function buildUserPrompt(input: SessionEnrichInput): string {
  const entryLines = input.entries.map((entry, i) => {
    const meta = [entry.time, entry.symbol, entry.tag]
      .filter((v): v is string => Boolean(v))
      .join(" / ");
    return `Entry ${i + 1}${meta ? ` (${meta})` : ""}: ${entry.narration}`;
  });
  const pnlLine = input.pnl ? `Stated P&L: ${input.pnl}\n` : "";
  return (
    `${pnlLine}` +
    `Raw narration entries follow. For each entry, rewrite the narration into ` +
    `tidy prose and infer optional tags (thesis, risk, emotion) without ` +
    `inventing anything. Then write a short session summary (2-4 sentences).\n\n` +
    `${entryLines.join("\n")}\n\n` +
    `Respond with JSON of this exact shape:\n` +
    `{"entries":[{"prose":"...","thesis":"...","risk":"...","emotion":"..."}],` +
    `"summary":"..."}\n` +
    `The entries array must have exactly ${input.entries.length} items in order. ` +
    `Use empty strings for tags you cannot infer.`
  );
}

function extractJson(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced && fenced[1] ? fenced[1] : trimmed;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) {
    throw new Error("enrich: model did not return JSON");
  }
  return JSON.parse(body.slice(start, end + 1));
}

function toTags(raw: Record<string, unknown>): EntryTags {
  const tags: EntryTags = {};
  const thesis = typeof raw.thesis === "string" ? raw.thesis.trim() : "";
  const risk = typeof raw.risk === "string" ? raw.risk.trim() : "";
  const emotion = typeof raw.emotion === "string" ? raw.emotion.trim() : "";
  if (thesis) tags.thesis = thesis;
  if (risk) tags.risk = risk;
  if (emotion) tags.emotion = emotion;
  return tags;
}

function parseResult(
  parsed: unknown,
  fallback: JournalEntry[],
): EnrichResult {
  const obj = (parsed ?? {}) as Record<string, unknown>;
  const rawEntries = Array.isArray(obj.entries) ? obj.entries : [];
  const entries: EnrichedEntry[] = fallback.map((entry, i) => {
    const raw = (rawEntries[i] ?? {}) as Record<string, unknown>;
    const prose =
      typeof raw.prose === "string" && raw.prose.trim()
        ? raw.prose.trim()
        : entry.narration;
    return { prose, tags: toTags(raw) };
  });
  const summary =
    typeof obj.summary === "string" && obj.summary.trim()
      ? obj.summary.trim()
      : undefined;
  return summary !== undefined ? { entries, summary } : { entries };
}

async function callChat(
  config: EnrichConfig,
  messages: ChatMessage[],
): Promise<string> {
  const url = `${config.baseUrl.replace(/\/+$/, "")}/chat/completions`;
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    config.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  );
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: 0.2,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(
        `enrich: LLM request failed (${res.status}) ${detail.slice(0, 200)}`,
      );
    }
    const data = (await res.json()) as ChatResponse;
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== "string") {
      throw new Error("enrich: LLM response missing message content");
    }
    return content;
  } finally {
    clearTimeout(timeout);
  }
}

export function createOpenAiEnricher(config: EnrichConfig): Enricher {
  async function enrich(input: SessionEnrichInput): Promise<EnrichResult> {
    if (input.entries.length === 0) {
      return { entries: [] };
    }
    const content = await callChat(config, [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: buildUserPrompt(input) },
    ]);
    return parseResult(extractJson(content), input.entries);
  }

  return { enabled: config.enabled, enrich };
}
