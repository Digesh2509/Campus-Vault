import type { ModerationCategory, StrikeRecord } from '../types/index';

export interface LocalModerationResult {
  allowed: boolean;
  category: ModerationCategory;
  severity: 'none' | 'low' | 'medium' | 'high';
  reason: string;
  matchedRule?: string;
}

export const BAN_DURATION_DAYS = 2;
export const BAN_DURATION_MS = BAN_DURATION_DAYS * 24 * 60 * 60 * 1000;

export interface StrikeTransitionResult {
  nextStrikes: number;
  isNowBanned: boolean;
  banExpiresAt?: string;
  warningHeadline: string;
  warningDetail: string;
  strikeRecord: StrikeRecord;
}

const PROFANITY_PATTERNS: RegExp[] = [
  /\b(f+u+c+k+\w*|sh+i+t+\w*|bullsh+i+t+\w*|dipsh+i+t+\w*|b+i+t+c+h+\w*|a+s+s+h+o+l+e+\w*|dumbass\w*|jackass\w*|b+a+s+t+a+r+d+\w*|d+i+c+k+h+e+a+d+\w*|c+u+n+t+\w*|m+o+t+h+e+r+f+u+c+k+\w*|w+h+o+r+e+\w*|s+l+u+t+\w*)\b/i,
  /\b(f\*+k|s\*+t|b\*+ch|a\$\$hole|fck|stfu|gtfo)\b/i,
];

const HARASSMENT_PATTERNS: RegExp[] = [
  /\b(kill\s+yourself|kys|go\s+die|drop\s+out\s+loser|nobody\s+likes\s+you|you\s+are\s+(pathetic|worthless|stupid|an\s+idiot|trash|garbage)|shut\s+up\s+(idiot|moron|loser|nerd|freak))\b/i,
  /\b(i\s+will\s+(hurt|beat|find|doxx|expose)\s+you|leak\s+your\s+(number|photos|address))\b/i,
];

const SPAM_PATTERNS: RegExp[] = [
  /(.)\1{9,}/i, // 10+ repeated characters
  /\b(free\s+crypto|click\s+here\s+to\s+win|guaranteed\s+money|telegram\s+me\s+for\s+leaks|buy\s+exam\s+papers\s+now|dm\s+for\s+paid\s+assignments)\b/i,
  /(https?:\/\/\S+.*){3,}/i, // 3+ URLs in one message
];

const PII_LEAK_PATTERNS: RegExp[] = [
  /\b(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/, // 10-digit phone number
];

export function checkLocalModeration(rawText: string): LocalModerationResult {
  const text = rawText.trim();

  if (!text) {
    return {
      allowed: false,
      category: 'spam',
      severity: 'low',
      reason: 'Message cannot be empty.',
      matchedRule: 'empty',
    };
  }

  for (const pattern of HARASSMENT_PATTERNS) {
    if (pattern.test(text)) {
      return {
        allowed: false,
        category: 'harassment',
        severity: 'high',
        reason: 'Direct harassment, personal attacks, or threats are strictly prohibited on CampusVault.',
        matchedRule: 'harassment_regex',
      };
    }
  }

  for (const pattern of PROFANITY_PATTERNS) {
    if (pattern.test(text)) {
      return {
        allowed: false,
        category: 'profanity',
        severity: 'medium',
        reason: 'Foul language or profanity detected by GuardBot local filter.',
        matchedRule: 'profanity_regex',
      };
    }
  }

  for (const pattern of SPAM_PATTERNS) {
    if (pattern.test(text)) {
      return {
        allowed: false,
        category: 'spam',
        severity: 'medium',
        reason: 'Promotional spam, link flooding, or character flooding is blocked to keep channels calm.',
        matchedRule: 'spam_regex',
      };
    }
  }

  // Detect excessive ALL CAPS shouting (> 18 letters and > 80% uppercase)
  const letters = text.replace(/[^a-zA-Z]/g, '');
  if (letters.length >= 18) {
    const uppercaseCount = letters.replace(/[^A-Z]/g, '').length;
    if (uppercaseCount / letters.length > 0.85) {
      return {
        allowed: false,
        category: 'spam',
        severity: 'low',
        reason: 'Excessive all-caps shouting is blocked to preserve a calm campus space.',
        matchedRule: 'all_caps_spam',
      };
    }
  }

  for (const pattern of PII_LEAK_PATTERNS) {
    if (pattern.test(text)) {
      return {
        allowed: false,
        category: 'pii_leak',
        severity: 'medium',
        reason: 'Sharing phone numbers in public channels violates CampusVault anonymity protections. Use encrypted DMs instead.',
        matchedRule: 'phone_pii',
      };
    }
  }

  return {
    allowed: true,
    category: 'clean',
    severity: 'none',
    reason: 'Passed local GuardBot rules.',
  };
}

export function applyStrikeTransition(
  currentStrikes: number,
  maxStrikes: number,
  attemptedText: string,
  category: ModerationCategory,
  reason: string,
  source: 'local' | 'gemini',
  nowIso: string = new Date().toISOString()
): StrikeTransitionResult {
  const nextStrikes = Math.min(maxStrikes, currentStrikes + 1);
  const isNowBanned = nextStrikes >= maxStrikes;
  const parsedNow = Date.parse(nowIso);
  const baseNowMs = Number.isNaN(parsedNow) ? Date.now() : parsedNow;
  const banExpiresAt = isNowBanned
    ? new Date(baseNowMs + BAN_DURATION_MS).toISOString()
    : undefined;

  const strikeRecord: StrikeRecord = {
    id: `strike_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: nowIso,
    attemptedText: attemptedText.slice(0, 140),
    category,
    reason,
    source,
  };

  const warningHeadline = isNowBanned
    ? `Strike ${nextStrikes}/${maxStrikes} — Posting Suspended for ${BAN_DURATION_DAYS} Days`
    : `GuardBot Warning — Strike ${nextStrikes} of ${maxStrikes}`;

  const warningDetail = isNowBanned
    ? `Your message was blocked (${reason}). You have reached ${maxStrikes} strikes and your account is restricted from posting for ${BAN_DURATION_DAYS} days (48 hours). You can message again automatically once the cooldown ends.`
    : `Message blocked before delivery: ${reason} Reaching ${maxStrikes} strikes triggers an automatic ${BAN_DURATION_DAYS}-day posting cooldown.`;

  return {
    nextStrikes,
    isNowBanned,
    banExpiresAt,
    warningHeadline,
    warningDetail,
    strikeRecord,
  };
}

export function resolveBanExpiryMs(
  banInfo: { isBanned: boolean; bannedAt?: string; banExpiresAt?: string }
): number | null {
  if (!banInfo.isBanned) return null;
  if (banInfo.banExpiresAt) {
    const parsed = Date.parse(banInfo.banExpiresAt);
    if (!Number.isNaN(parsed)) return parsed;
  }
  if (banInfo.bannedAt) {
    const parsed = Date.parse(banInfo.bannedAt);
    if (!Number.isNaN(parsed)) return parsed + BAN_DURATION_MS;
  }
  return null;
}

export function getBanRemainingMs(
  banInfo: { isBanned: boolean; bannedAt?: string; banExpiresAt?: string },
  nowMs: number = Date.now()
): number {
  if (!banInfo.isBanned) return 0;
  const expiresMs = resolveBanExpiryMs(banInfo);
  if (expiresMs === null) return BAN_DURATION_MS;
  return Math.max(0, expiresMs - nowMs);
}

export function isBanActive(
  banInfo: { isBanned: boolean; bannedAt?: string; banExpiresAt?: string },
  nowMs: number = Date.now()
): boolean {
  if (!banInfo.isBanned) return false;
  const expiresMs = resolveBanExpiryMs(banInfo);
  if (expiresMs === null) return true;
  return nowMs < expiresMs;
}

export function formatBanCountdown(remainingMs: number): string {
  if (remainingMs <= 0) return '0m';
  const totalMinutes = Math.max(1, Math.ceil(remainingMs / (60 * 1000)));
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    if (hours > 0 && minutes > 0) return `${days}d ${hours}h ${minutes}m`;
    if (hours > 0) return `${days}d ${hours}h`;
    if (minutes > 0) return `${days}d ${minutes}m`;
    return `${days}d 0h`;
  }
  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  return `${minutes}m`;
}

export function reconcileUserBanState<
  T extends {
    isBanned: boolean;
    strikes: number;
    bannedAt?: string;
    banExpiresAt?: string;
  }
>(user: T, nowMs: number = Date.now()): T {
  if (!user.isBanned) return user;
  const expiresMs = resolveBanExpiryMs(user);
  if (expiresMs !== null && nowMs >= expiresMs) {
    return {
      ...user,
      isBanned: false,
      strikes: 0,
      bannedAt: undefined,
      banExpiresAt: undefined,
    };
  }
  if (!user.banExpiresAt && expiresMs !== null) {
    return {
      ...user,
      banExpiresAt: new Date(expiresMs).toISOString(),
    };
  }
  return user;
}

export function isValidMobileNumber(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  return /^\d{10}$/.test(digits);
}

export function normalizeMobileNumber(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 10);
}

export function hashMobileForPrivacy(digits: string): string {
  // Deterministic lightweight non-reversible display hash for local storage privacy
  let hash = 2166136261;
  for (let i = 0; i < digits.length; i++) {
    hash ^= digits.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `cv_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

const HANDLE_ADJECTIVES = [
  'Quiet',
  'Calm',
  'Silent',
  'Lucid',
  'Steady',
  'Subtle',
  'Mindful',
  'Velvet',
  'Nocturne',
  'Cobalt',
  'Silver',
  'Pensive',
];

const HANDLE_NOUNS = [
  'Scholar',
  'Reader',
  'Coder',
  'Owl',
  'Archivist',
  'Thinker',
  'NoteTaker',
  'Voyager',
  'Draftsman',
  'Listener',
  'Mentor',
  'Solstice',
];

export function generateCampusHandle(seed?: number): string {
  const adjIdx =
    seed !== undefined
      ? Math.abs(seed) % HANDLE_ADJECTIVES.length
      : Math.floor(Math.random() * HANDLE_ADJECTIVES.length);
  const nounIdx =
    seed !== undefined
      ? Math.abs(Math.floor(seed / 7) + 3) % HANDLE_NOUNS.length
      : Math.floor(Math.random() * HANDLE_NOUNS.length);
  const num =
    seed !== undefined
      ? 100 + (Math.abs(seed * 37) % 899)
      : 100 + Math.floor(Math.random() * 899);

  return `${HANDLE_ADJECTIVES[adjIdx]}${HANDLE_NOUNS[nounIdx]}_${num}`;
}

export function isValidCampusHandle(handle: string): boolean {
  return /^[A-Za-z][A-Za-z0-9_]{3,23}$/.test(handle.trim());
}
