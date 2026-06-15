import type { TradeTag } from "../journal/index.js";

export interface DetectResult {
  mark: boolean;
  tag?: TradeTag;
}

interface PhraseRule {
  tag?: TradeTag;
  phrases: string[];
}

const RULES: PhraseRule[] = [
  { tag: "exit", phrases: ["exit", "close", "closed"] },
  { tag: "add", phrases: ["add", "adding", "scale in", "scaling in"] },
  { tag: "trim", phrases: ["trim", "scaling out", "taking some off"] },
  { tag: "entry", phrases: ["entry", "entering", "got in"] },
  { phrases: ["mark trade", "log this", "log trade"] },
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasPhrase(haystack: string, phrase: string): boolean {
  const pattern = new RegExp(
    `\\b${escapeRegExp(phrase).replace(/\s+/g, "\\s+")}\\b`,
    "i",
  );
  return pattern.test(haystack);
}

export function detectCommand(text: string): DetectResult {
  if (!text) return { mark: false };
  for (const rule of RULES) {
    for (const phrase of rule.phrases) {
      if (hasPhrase(text, phrase)) {
        return rule.tag ? { mark: true, tag: rule.tag } : { mark: true };
      }
    }
  }
  return { mark: false };
}
