import synonymConfig from "../../../config/banglish-synonyms.json";
import type { DetectedLanguage } from "@/db/schema/enums";

const SYNONYM_MAP: Record<string, string> = synonymConfig.synonyms;
const STOP_WORDS = new Set<string>(synonymConfig.stopWords.map((w) => w.toLowerCase()));

const BN_DIGIT_MAP: Record<string, string> = {
  "০": "0",
  "১": "1",
  "২": "2",
  "৩": "3",
  "৪": "4",
  "৫": "5",
  "৬": "6",
  "৭": "7",
  "৮": "8",
  "৯": "9",
};

// Bengali Unicode Composition Exclusions: fold decomposed (base + nukta U+09BC) -> precomposed
const BN_NUKTA_PAIRS: Array<[RegExp, string]> = [
  [/ড়/g, "ড়"], // ড + ় -> ড়
  [/ঢ়/g, "ঢ়"], // ঢ + ় -> ঢ়
  [/য়/g, "য়"], // য + ় -> য়
  [/য়/g, "য়"],
];

// Khanda Ta (ৎ U+09CE) normalized consistently to ত্ (U+09A4 U+09CD) for trigram matching
const KHANDA_TA_REGEX = /ৎ/g;

// Strip stray ZWJ (U+200D) / ZWNJ (U+200C) except when immediately adjacent to Bengali Virama/Hasanta (U+09CD)
const STRAY_JOINER_REGEX = /(?<!্)[‌‍](?!্)/g;

const BENGALI_CHAR_REGEX = /[ঀ-৿]/;
const LATIN_CHAR_REGEX = /[a-zA-Z]/;

/**
 * Shared single-source Bengali + Banglish normalizer.
 * Executed identically on DB writes (businesses.search_normalized) AND search queries.
 */
export function normalizeBnText(
  raw: string,
  options: { stripStopWords?: boolean; expandSynonyms?: boolean } = {}
): string {
  const { stripStopWords = true, expandSynonyms = true } = options;
  if (!raw) return "";

  // 1. Unicode NFC normalization
  let text = raw.normalize("NFC");

  // 2. Fold Bengali Unicode Composition Exclusions (ড়, ঢ়, য়)
  for (const [pattern, replacement] of BN_NUKTA_PAIRS) {
    text = text.replace(pattern, replacement);
  }

  // 3. Strip stray ZWJ/ZWNJ outside conjuncts
  text = text.replace(STRAY_JOINER_REGEX, "");

  // 4. Normalize Khanda Ta variants
  text = text
    .replace(KHANDA_TA_REGEX, "ত্")
    .replace(/ত\s*্?\s*স/g, "ত্স")
    .replace(/তস/g, "ত্স");

  // 5. Convert Bengali digits (০-৯) to ASCII (0-9)
  text = text.replace(/[০-৯]/g, (d) => BN_DIGIT_MAP[d] ?? d);

  // 6. Lowercase Latin & strip punctuation (preserve Bengali script, ASCII alphanumeric, whitespace)
  text = text
    .toLowerCase()
    .replace(/[^ঀ-৿a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  text = text.replace(/ত্\s*স/g, "ত্ স");

  if (!text) return "";

  const tokens = text.split(" ");
  const out: string[] = [];

  for (const token of tokens) {
    if (!token) continue;
    if (stripStopWords && STOP_WORDS.has(token)) continue;

    if (expandSynonyms && SYNONYM_MAP[token]) {
      const mapped = SYNONYM_MAP[token]!;
      out.push(mapped);
      // Keep original Bengali token alongside canonical English synonym for cross-script matching
      if (BENGALI_CHAR_REGEX.test(token) && mapped !== token) {
        out.push(token);
      }
    } else {
      out.push(token);
    }
  }

  return Array.from(new Set(out)).join(" ").trim();
}

/**
 * Detects whether consumer text is Bengali, English, or Banglish (romanized Bengali / mixed).
 */
export function detectReviewLanguage(text: string): DetectedLanguage {
  const hasBn = BENGALI_CHAR_REGEX.test(text);
  const hasLatin = LATIN_CHAR_REGEX.test(text);

  if (hasBn && !hasLatin) return "bn";
  if (hasBn && hasLatin) return "banglish";

  const lowerTokens = text.toLowerCase().split(/\W+/);
  const banglishHits = lowerTokens.filter((t) => Boolean(SYNONYM_MAP[t])).length;
  if (banglishHits >= 1) return "banglish";
  return "en";
}

/**
 * Generates an ASCII canonical URL slug from English or Bengali business name + area.
 */
export function toCanonicalSlug(nameEn: string, areaSlug: string): string {
  const base = `${nameEn} ${areaSlug}`
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 72);
  return base || `biz-${Date.now()}`;
}

/**
 * Lightweight phonetic Bengali -> Latin transliterator for 120m duplicate entity resolution
 * ("কাচ্চি ভাই" <-> "kacchi bhai").
 */
const BN_TO_LATIN: Record<string, string> = {
  "অ": "o", "আ": "a", "ই": "i", "ঈ": "i", "উ": "u", "ঊ": "u", "এ": "e", "ঐ": "oi", "ও": "o", "ঔ": "ou",
  "া": "a", "ি": "i", "ী": "i", "ু": "u", "ূ": "u", "ে": "e", "ৈ": "oi", "ো": "o", "ৌ": "ou",
  "ক": "k", "খ": "kh", "গ": "g", "ঘ": "gh", "চ": "ch", "ছ": "ch", "জ": "j", "ঝ": "jh",
  "ট": "t", "ঠ": "th", "ড": "d", "ঢ": "dh", "ণ": "n", "ত": "t", "থ": "th", "দ": "d", "ধ": "dh", "ন": "n",
  "প": "p", "ফ": "f", "ব": "b", "ভ": "bh", "ম": "m", "য": "j", "র": "r", "ল": "l",
  "শ": "sh", "ষ": "sh", "স": "s", "হ": "h", "ড়": "r", "ঢ়": "rh", "য়": "y", "ং": "ng", "্": "",
};

export function transliterateBnToLatin(input: string): string {
  return normalizeBnText(input, { stripStopWords: true, expandSynonyms: false })
    .split("")
    .map((ch) => BN_TO_LATIN[ch] ?? ch)
    .join("")
    .replace(/chch/g, "ch")
    .replace(/([bcdfghjklmnpqrstvwxyz])\1/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}
