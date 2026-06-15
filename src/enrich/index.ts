export type {
  EnrichConfig,
  EnrichResult,
  EnrichedEntry,
  EntryTags,
  Enricher,
  SessionEnrichInput,
} from "./types.js";

import type { EnrichConfig, Enricher, SessionEnrichInput } from "./types.js";
import { createOpenAiEnricher } from "./openai.js";

export { createOpenAiEnricher } from "./openai.js";

const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_MODEL = "gpt-4o-mini";

function envFlag(value: string | undefined): boolean {
  if (!value) return false;
  return /^(1|true|yes|on)$/i.test(value.trim());
}

export function resolveEnrichConfig(
  overrides: Partial<EnrichConfig> = {},
): EnrichConfig {
  const enabled = overrides.enabled ?? envFlag(process.env.JOURNAL_ENRICH);
  const baseUrl =
    overrides.baseUrl ?? process.env.JOURNAL_LLM_BASE_URL ?? DEFAULT_BASE_URL;
  const apiKey = overrides.apiKey ?? process.env.JOURNAL_LLM_API_KEY;
  const model =
    overrides.model ?? process.env.JOURNAL_LLM_MODEL ?? DEFAULT_MODEL;
  const config: EnrichConfig = { enabled, baseUrl, model };
  if (apiKey) config.apiKey = apiKey;
  if (overrides.timeoutMs !== undefined) config.timeoutMs = overrides.timeoutMs;
  return config;
}

function createNoopEnricher(): Enricher {
  return {
    enabled: false,
    async enrich(input: SessionEnrichInput) {
      return {
        entries: input.entries.map((entry) => ({
          prose: entry.narration,
          tags: {},
        })),
      };
    },
  };
}

export function createEnricher(
  overrides: Partial<EnrichConfig> = {},
): Enricher {
  const config = resolveEnrichConfig(overrides);
  if (!config.enabled) {
    return createNoopEnricher();
  }
  return createOpenAiEnricher(config);
}
