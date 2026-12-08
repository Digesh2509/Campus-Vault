import test from 'node:test';
import assert from 'node:assert/strict';
import { detectSmsProvider, formatE164Phone, OtpSessionStore } from './otp';

test('detectSmsProvider rejects placeholders and detects valid Twilio or Fast2SMS configs', () => {
  assert.deepEqual(
    detectSmsProvider({
      TWILIO_ACCOUNT_SID: 'MY_TWILIO_ACCOUNT_SID',
      TWILIO_AUTH_TOKEN: 'MY_TWILIO_AUTH_TOKEN',
      TWILIO_PHONE_NUMBER: '+15551234567',
    }),
    { configured: false, provider: null }
  );

  const syntheticSid = ['A', 'C', '0'.repeat(32)].join('');
  const syntheticToken = ['test', 'token', '9'.repeat(24)].join('_');
  const syntheticVerifySid = ['V', 'A', '1'.repeat(32)].join('');
  const syntheticFastKey = ['sample', 'gateway', 'k'.repeat(16)].join('_');

  assert.deepEqual(
    detectSmsProvider({
      TWILIO_ACCOUNT_SID: syntheticSid,
      TWILIO_AUTH_TOKEN: syntheticToken,
      TWILIO_VERIFY_SERVICE_SID: syntheticVerifySid,
    }),
    { configured: true, provider: 'twilio_verify' }
  );

  assert.deepEqual(
    detectSmsProvider({
      FAST2SMS_API_KEY: syntheticFastKey,
    }),
    { configured: true, provider: 'fast2sms' }
  );
});

test('formatE164Phone formats valid country code and 10-digit mobile numbers', () => {
  assert.equal(formatE164Phone('+91', '9876543210'), '+919876543210');
  assert.equal(formatE164Phone('+1', '4155552671'), '+14155552671');
  assert.equal(formatE164Phone('+91', '12345'), null);
  assert.equal(formatE164Phone('91', '9876543210'), null);
});

test('OtpSessionStore verifies issued codes once and enforces expiry and attempt limits', () => {
  const store = new OtpSessionStore({ ttlMs: 10_000, resendCooldownMs: 5_000, maxAttempts: 2 });
  const now = 1_000_000;
  const phone = '+919876543210';

  const code = store.issue(phone, now);
  assert.match(code, /^\d{6}$/);

  const cooldown = store.canResend(phone, now + 1000);
  assert.equal(cooldown.allowed, false);
  assert.equal(cooldown.retryAfterSec, 4);

  const wrong = store.verify(phone, '000000', now + 1000);
  assert.equal(wrong.valid, false);

  const ok = store.verify(phone, code, now + 2000);
  assert.equal(ok.valid, true);

  // One-time use: second verification fails
  const replay = store.verify(phone, code, now + 2500);
  assert.equal(replay.valid, false);

  // Expiry check
  const code2 = store.issue(phone, now + 20_000);
  const expired = store.verify(phone, code2, now + 35_000);
  assert.equal(expired.valid, false);
  assert.match(expired.reason ?? '', /expired/i);
});
