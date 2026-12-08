import type { AvatarPresetId, UserProfile } from '../types/index';
import {
  generateCampusHandle,
  hashMobileForPrivacy,
  isValidCampusHandle,
  isValidMobileNumber,
  normalizeMobileNumber,
  reconcileUserBanState,
} from './moderation';

const PRESET_POOL: AvatarPresetId[] = [
  'prism',
  'orbit',
  'hex',
  'wave',
  'lattice',
  'monolith',
  'nova',
  'cipher',
];

export const RESERVED_CAMPUS_HANDLES = [
  'GuardBot',
  'CobaltArchivist_408',
  'VelvetDraftsman_312',
  'LucidCircuit_519',
  'SilverOwl_204',
  'SilentReader_117',
  'NocturneNote_683',
];

export function deriveUserIdFromMobile(rawMobile: string): string {
  const digits = normalizeMobileNumber(rawMobile);
  return `user_${hashMobileForPrivacy(digits)}`;
}

export function deriveAvatarPresetFromMobile(rawMobile: string): AvatarPresetId {
  const digits = normalizeMobileNumber(rawMobile);
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    sum = (sum * 31 + digits.charCodeAt(i)) % 997;
  }
  return PRESET_POOL[sum % PRESET_POOL.length];
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

/**
 * Checks whether a username is already claimed by any registered account
 * or reserved campus senior/peer handle — never disclosing any phone number.
 */
export function isUsernameTaken(
  rawUsername: string,
  existingAccounts: Record<string, UserProfile>,
  options?: {
    excludeUserId?: string;
    reservedHandles?: string[];
  }
): boolean {
  const target = normalizeUsername(rawUsername);
  if (!target) return false;

  const reserved = options?.reservedHandles ?? RESERVED_CAMPUS_HANDLES;
  if (reserved.some((h) => normalizeUsername(h) === target)) {
    return true;
  }

  for (const account of Object.values(existingAccounts)) {
    if (options?.excludeUserId && account.id === options.excludeUserId) {
      continue;
    }
    if (normalizeUsername(account.handle) === target) {
      return true;
    }
  }

  return false;
}

export function suggestAvailableUsername(
  existingAccounts: Record<string, UserProfile>,
  reservedHandles: string[] = RESERVED_CAMPUS_HANDLES
): string {
  for (let attempt = 0; attempt < 25; attempt++) {
    const candidate = generateCampusHandle();
    if (!isUsernameTaken(candidate, existingAccounts, { reservedHandles })) {
      return candidate;
    }
  }
  return `QuietScholar_${Math.floor(1000 + Math.random() * 8999)}`;
}

export type CreateAccountResult =
  | { ok: true; profile: UserProfile }
  | { ok: false; field: 'username' | 'mobile'; error: string };

export function createNewAccount(
  existingAccounts: Record<string, UserProfile>,
  params: {
    mobile: string;
    username: string;
    yearLabel: string;
    department: string;
    avatarPreset: AvatarPresetId;
    customAvatarDataUrl?: string;
    nowIso?: string;
  }
): CreateAccountResult {
  const trimmedUsername = params.username.trim();
  const digits = normalizeMobileNumber(params.mobile);

  if (!isValidCampusHandle(trimmedUsername)) {
    return {
      ok: false,
      field: 'username',
      error:
        'Username must be 4–24 characters, start with a letter, and use only letters, numbers, or underscores.',
    };
  }

  if (isUsernameTaken(trimmedUsername, existingAccounts)) {
    return {
      ok: false,
      field: 'username',
      error: 'This username is already taken. Please pick another username or tap Suggest.',
    };
  }

  if (!isValidMobileNumber(digits)) {
    return {
      ok: false,
      field: 'mobile',
      error: 'Enter a valid 10-digit mobile number to create your account.',
    };
  }

  const mobileHash = hashMobileForPrivacy(digits);
  const userId = `user_${mobileHash}`;

  if (existingAccounts[userId]) {
    return {
      ok: false,
      field: 'mobile',
      error: 'An account already exists for this mobile number. Switch to Log In instead.',
    };
  }

  const isSenior = params.yearLabel === '3rd Year' || params.yearLabel === '4th Year';
  const profile: UserProfile = {
    id: userId,
    handle: trimmedUsername,
    mobileHash,
    mobileLast4: digits.slice(-4),
    avatarPreset: params.avatarPreset,
    customAvatarDataUrl: params.customAvatarDataUrl,
    role: isSenior ? 'senior' : 'student',
    yearLabel: params.yearLabel || '1st Year',
    department: params.department || 'Computer Science',
    joinedAt: params.nowIso || new Date().toISOString(),
    strikes: 0,
    maxStrikes: 3,
    isBanned: false,
    strikeHistory: [],
  };

  return { ok: true, profile };
}

export type LoginAccountResult =
  | { ok: true; profile: UserProfile }
  | { ok: false; error: string };

/**
 * Authenticates a returning user using ONLY username + 10-digit mobile number.
 * Never discloses whether a phone number belongs to a different username.
 */
export function authenticateExistingAccount(
  existingAccounts: Record<string, UserProfile>,
  params: {
    mobile: string;
    username: string;
    nowIso?: string;
  }
): LoginAccountResult {
  const trimmedUsername = params.username.trim();
  const digits = normalizeMobileNumber(params.mobile);

  if (!trimmedUsername) {
    return { ok: false, error: 'Enter your username to log in.' };
  }
  if (!isValidMobileNumber(digits)) {
    return { ok: false, error: 'Enter your registered 10-digit mobile number.' };
  }

  const userId = deriveUserIdFromMobile(digits);
  const account = existingAccounts[userId];

  if (!account || normalizeUsername(account.handle) !== normalizeUsername(trimmedUsername)) {
    return {
      ok: false,
      error:
        'Username and mobile number do not match an existing account. Check your details or create a new account.',
    };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const nowMs = Number.isNaN(Date.parse(nowIso)) ? Date.now() : Date.parse(nowIso);
  return { ok: true, profile: reconcileUserBanState(account, nowMs) };
}

export type ResetUsernameResult =
  | { ok: true; profile: UserProfile; previousHandle: string }
  | { ok: false; field: 'mobile' | 'username'; error: string };

/**
 * Allows a user who forgot their username to set a new unique username
 * using their registered 10-digit mobile number, preserving their full account
 * (DMs, bookmarks, year, department, avatar, and moderation history).
 */
export function resetUsernameByMobile(
  existingAccounts: Record<string, UserProfile>,
  params: {
    mobile: string;
    newUsername: string;
    nowIso?: string;
  }
): ResetUsernameResult {
  const digits = normalizeMobileNumber(params.mobile);
  const trimmedUsername = params.newUsername.trim();

  if (!isValidMobileNumber(digits)) {
    return {
      ok: false,
      field: 'mobile',
      error: 'Enter your registered 10-digit mobile number to verify your account.',
    };
  }

  const userId = deriveUserIdFromMobile(digits);
  const account = existingAccounts[userId];

  if (!account) {
    return {
      ok: false,
      field: 'mobile',
      error: 'No account found for this mobile number. Check the digits or create a new account.',
    };
  }

  if (!isValidCampusHandle(trimmedUsername)) {
    return {
      ok: false,
      field: 'username',
      error:
        'Username must be 4–24 characters, start with a letter, and use only letters, numbers, or underscores.',
    };
  }

  if (isUsernameTaken(trimmedUsername, existingAccounts, { excludeUserId: account.id })) {
    return {
      ok: false,
      field: 'username',
      error: 'This username is already taken. Please pick another username or tap Suggest.',
    };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const nowMs = Number.isNaN(Date.parse(nowIso)) ? Date.now() : Date.parse(nowIso);
  const reconciled = reconcileUserBanState(account, nowMs);

  return {
    ok: true,
    previousHandle: reconciled.handle,
    profile: {
      ...reconciled,
      handle: trimmedUsername,
    },
  };
}
