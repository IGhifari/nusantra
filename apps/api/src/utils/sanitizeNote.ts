const MAX_NOTE_LENGTH = 140;
const URL_REPLACEMENT = '[tautan dihapus]';

// Short default Indonesian profanity & common spam terms; extensible via PROFANITY_WORDS env
const DEFAULT_PROFANITY_WORDS = Object.freeze([
  'anjing',
  'bangsat',
  'bajingan',
  'brengsek',
  'goblok',
  'tolol',
  'kontol',
  'memek',
  'ngentot',
  'jancok',
  'jancuk',
  'slot gacor',
  'judi online',
]);

// Matches http(s) URLs, www. domains, and common shortener/messenger spam links
const URL_REGEX =
  /(?:https?:\/\/\S+|www\.[^\s/$.?#].\S*|\b(?:t\.me|bit\.ly|wa\.me|tinyurl\.com|s\.id)\/\S+)/gi;

export interface SanitizeReportNoteOptions {
  profanityWords?: readonly string[];
}

export interface SanitizeReportNoteResult {
  note: string;
  needsReview: boolean;
  reason: string | null;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function parseProfanityWords(rawEnv: string | null | undefined = process.env.PROFANITY_WORDS): string[] {
  const extra = String(rawEnv || '')
    .split(',')
    .map((w) => w.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set([...DEFAULT_PROFANITY_WORDS, ...extra])];
}

/**
 * Normalizes and sanitizes optional free-text report notes:
 * - strips ASCII control characters
 * - collapses excessive whitespace
 * - replaces URLs/spam links with "[tautan dihapus]"
 * - enforces <= 140 character length
 * - flags (never rejects!) reports matching URL sanitization or profanity list for admin review
 */
export function sanitizeReportNote(
  rawNote: unknown,
  { profanityWords }: SanitizeReportNoteOptions = {}
): SanitizeReportNoteResult {
  if (typeof rawNote !== 'string') {
    return { note: '', needsReview: false, reason: null };
  }

  // Strip control characters (\x00-\x1F, \x7F) and collapse whitespace
  // eslint-disable-next-line no-control-regex
  let cleaned = rawNote.replace(/[\u0000-\u001F\u007F]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return { note: '', needsReview: false, reason: null };
  }

  let hadUrl = false;
  cleaned = cleaned.replace(URL_REGEX, () => {
    hadUrl = true;
    return URL_REPLACEMENT;
  });

  // Collapse any extra spaces produced around replacements and clamp to 140 chars
  cleaned = cleaned.replace(/\s+/g, ' ').trim();
  if (cleaned.length > MAX_NOTE_LENGTH) {
    cleaned = cleaned.slice(0, MAX_NOTE_LENGTH).trimEnd();
  }

  const words: readonly string[] = Array.isArray(profanityWords) ? profanityWords : parseProfanityWords();
  let hadProfanity = false;
  for (const term of words) {
    if (!term) continue;
    const pattern = new RegExp(`\\b${escapeRegex(term)}\\b`, 'i');
    if (pattern.test(cleaned)) {
      hadProfanity = true;
      break;
    }
  }

  const reasons: string[] = [];
  if (hadUrl) reasons.push('url_sanitized');
  if (hadProfanity) reasons.push('profanity_match');

  return {
    note: cleaned,
    needsReview: reasons.length > 0,
    reason: reasons.length > 0 ? reasons.join(',') : null,
  };
}
