import type { JournalEntry } from "../journal/index.js";

export interface EnrichConfig {
  enabled: boolean;
  baseUrl: string;
  apiKey?: string;
  model: string;
  timeoutMs?: number;
}

export interface EnrichedEntry {
  prose: string;
  tags: EntryTags;
}

export interface EntryTags {
  thesis?: string;
  risk?: string;
  emotion?: string;
}

export interface EnrichResult {
  entries: EnrichedEntry[];
  summary?: string;
}

export interface SessionEnrichInput {
  entries: JournalEntry[];
  pnl?: string;
}

export interface Enricher {
  readonly enabled: boolean;
  enrich(input: SessionEnrichInput): Promise<EnrichResult>;
}
