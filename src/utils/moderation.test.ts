import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyStrikeTransition,
  BAN_DURATION_MS,
  checkLocalModeration,
  formatBanCountdown,
  generateCampusHandle,
  getBanRemainingMs,
  hashMobileForPrivacy,
  isBanActive,
  isValidCampusHandle,
  isValidMobileNumber,
  reconcileUserBanState,
} from './moderation';

test('checkLocalModeration allows normal respectful academic questions', () => {
  const res = checkLocalModeration(
    'Does anyone have the Sem 3 DSA midsem notes or know where the library photocopy desk is?'
  );
  assert.equal(res.allowed, true);
  assert.equal(res.category, 'clean');
});

test('checkLocalModeration blocks profanity, harassment, spam, and phone leaks', () => {
  const profanity = checkLocalModeration('This assignment is absolute bullshit');
  assert.equal(profanity.allowed, false);
  assert.equal(profanity.category, 'profanity');

  const harassment = checkLocalModeration('shut up idiot nobody likes you');
  assert.equal(harassment.allowed, false);
  assert.equal(harassment.category, 'harassment');

  const spam = checkLocalModeration('aaaaaaaaaaaaaaaaaa buy exam papers now');
  assert.equal(spam.allowed, false);
  assert.equal(spam.category, 'spam');

  const pii = checkLocalModeration('Call me at 9876543210 for notes');
  assert.equal(pii.allowed, false);
  assert.equal(pii.category, 'pii_leak');
});

test('applyStrikeTransition tracks strikes and sets 2-day cooldown on 3rd strike', () => {
  const nowIso = '2026-12-07T12:00:00.000Z';
  const s1 = applyStrikeTransition(0, 3, 'bad word', 'profanity', 'Foul language', 'local', nowIso);
  assert.equal(s1.nextStrikes, 1);
  assert.equal(s1.isNowBanned, false);
  assert.equal(s1.banExpiresAt, undefined);

  const s2 = applyStrikeTransition(s1.nextStrikes, 3, 'harassment', 'harassment', 'Harassment', 'gemini', nowIso);
  assert.equal(s2.nextStrikes, 2);
  assert.equal(s2.isNowBanned, false);
  assert.equal(s2.banExpiresAt, undefined);

  const s3 = applyStrikeTransition(s2.nextStrikes, 3, 'third offense', 'profanity', 'Foul language', 'local', nowIso);
  assert.equal(s3.nextStrikes, 3);
  assert.equal(s3.isNowBanned, true);
  assert.equal(s3.banExpiresAt, '2026-12-09T12:00:00.000Z');
  assert.match(s3.warningHeadline, /Suspended for 2 Days/i);
  assert.match(s3.warningDetail, /2 days/i);
});

test('2-day ban automatically expires and restores messaging privileges', () => {
  const bannedAt = '2026-12-07T12:00:00.000Z';
  const banExpiresAt = '2026-12-09T12:00:00.000Z';
  const bannedMs = Date.parse(bannedAt);

  const bannedUser = {
    strikes: 3,
    isBanned: true,
    bannedAt,
    banExpiresAt,
  };

  // Still suspended after 47h 59m
  const justBeforeExpiry = bannedMs + BAN_DURATION_MS - 60_000;
  assert.equal(isBanActive(bannedUser, justBeforeExpiry), true);
  assert.equal(getBanRemainingMs(bannedUser, justBeforeExpiry), 60_000);
  assert.equal(formatBanCountdown(BAN_DURATION_MS), '2d 0h');
  assert.equal(formatBanCountdown(60_000), '1m');

  const stillBanned = reconcileUserBanState(bannedUser, justBeforeExpiry);
  assert.equal(stillBanned.isBanned, true);
  assert.equal(stillBanned.strikes, 3);

  // Automatically lifted at 48h (2 days)
  const atExpiry = bannedMs + BAN_DURATION_MS;
  assert.equal(isBanActive(bannedUser, atExpiry), false);
  assert.equal(getBanRemainingMs(bannedUser, atExpiry), 0);

  const restored = reconcileUserBanState(bannedUser, atExpiry);
  assert.equal(restored.isBanned, false);
  assert.equal(restored.strikes, 0);
  assert.equal(restored.bannedAt, undefined);
  assert.equal(restored.banExpiresAt, undefined);

  // Legacy banned profile with only bannedAt still resolves 2-day expiry
  const legacyUser: {
    strikes: number;
    isBanned: boolean;
    bannedAt?: string;
    banExpiresAt?: string;
  } = { strikes: 3, isBanned: true, bannedAt };
  const backfilled = reconcileUserBanState(legacyUser, bannedMs + 3600_000);
  assert.equal(backfilled.banExpiresAt, banExpiresAt);
  const legacyRestored = reconcileUserBanState(legacyUser, atExpiry);
  assert.equal(legacyRestored.isBanned, false);
});

test('mobile validation, hashing, and handle rules behave strictly', () => {
  assert.equal(isValidMobileNumber('9876543210'), true);
  assert.equal(isValidMobileNumber('98765'), false);
  assert.equal(isValidMobileNumber('987654321012'), false);
  assert.equal(hashMobileForPrivacy('9876543210'), hashMobileForPrivacy('9876543210'));
  assert.notEqual(hashMobileForPrivacy('9876543210'), hashMobileForPrivacy('9876543211'));

  const generated = generateCampusHandle(42);
  assert.equal(isValidCampusHandle(generated), true);
  assert.equal(isValidCampusHandle('ab'), false);
  assert.equal(isValidCampusHandle('Invalid Handle!'), false);
});
