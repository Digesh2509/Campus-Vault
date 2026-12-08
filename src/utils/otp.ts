import crypto from 'node:crypto';

export interface OtpRecord {
  phoneE164: string;
  codeHash: string;
  salt: string;
  expiresAt: number;
  createdAt: number;
  attempts: number;
}

export interface OtpStoreOptions {
  ttlMs?: number;
  resendCooldownMs?: number;
  maxAttempts?: number;
}

export class OtpSessionStore {
  private readonly records = new Map<string, OtpRecord>();
  private readonly ttlMs: number;
  private readonly resendCooldownMs: number;
  private readonly maxAttempts: number;

  constructor(options: OtpStoreOptions = {}) {
    this.ttlMs = options.ttlMs ?? 5 * 60 * 1000; // 5 minutes
    this.resendCooldownMs = options.resendCooldownMs ?? 30 * 1000; // 30 seconds
    this.maxAttempts = options.maxAttempts ?? 5;
  }

  private hashCode(code: string, salt: string): string {
    return crypto.createHash('sha256').update(`${salt}:${code}`).digest('hex');
  }

  canResend(phoneE164: string, now: number = Date.now()): { allowed: boolean; retryAfterSec: number } {
    const existing = this.records.get(phoneE164);
    if (!existing) return { allowed: true, retryAfterSec: 0 };
    const elapsed = now - existing.createdAt;
    if (elapsed < this.resendCooldownMs) {
      return {
        allowed: false,
        retryAfterSec: Math.ceil((this.resendCooldownMs - elapsed) / 1000),
      };
    }
    return { allowed: true, retryAfterSec: 0 };
  }

  issue(phoneE164: string, now: number = Date.now()): string {
    const code = crypto.randomInt(100000, 1000000).toString();
    const salt = crypto.randomBytes(16).toString('hex');
    const codeHash = this.hashCode(code, salt);

    this.records.set(phoneE164, {
      phoneE164,
      codeHash,
      salt,
      createdAt: now,
      expiresAt: now + this.ttlMs,
      attempts: 0,
    });

    return code;
  }

  verify(
    phoneE164: string,
    submittedCode: string,
    now: number = Date.now()
  ): { valid: boolean; reason?: string } {
    const record = this.records.get(phoneE164);
    if (!record) {
      return { valid: false, reason: 'No active verification code found. Request a new SMS code.' };
    }

    if (now > record.expiresAt) {
      this.records.delete(phoneE164);
      return { valid: false, reason: 'This verification code has expired. Request a new SMS code.' };
    }

    if (record.attempts >= this.maxAttempts) {
      this.records.delete(phoneE164);
      return { valid: false, reason: 'Too many failed attempts. Request a new SMS code.' };
    }

    record.attempts += 1;

    const expectedBuf = Buffer.from(record.codeHash, 'hex');
    const actualBuf = Buffer.from(this.hashCode(submittedCode.trim(), record.salt), 'hex');

    if (expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf)) {
      this.records.delete(phoneE164);
      return { valid: true };
    }

    const remaining = Math.max(0, this.maxAttempts - record.attempts);
    return {
      valid: false,
      reason:
        remaining > 0
          ? `Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
          : 'Too many failed attempts. Request a new SMS code.',
    };
  }
}

export function formatE164Phone(countryCode: string, localDigits: string): string | null {
  const cleanCountry = countryCode.replace(/[^\d+]/g, '');
  const cleanDigits = localDigits.replace(/\D/g, '');
  if (!/^\+\d{1,3}$/.test(cleanCountry)) return null;
  if (!/^\d{10}$/.test(cleanDigits)) return null;
  return `${cleanCountry}${cleanDigits}`;
}

export type SmsProviderType = 'twilio_verify' | 'twilio_sms' | 'fast2sms' | null;

function isPlaceholderSecret(val: string | undefined): boolean {
  if (!val) return true;
  const trimmed = val.trim();
  if (!trimmed) return true;
  return /^(my_|your_|placeholder|example|changeme|xxx)/i.test(trimmed);
}

export function detectSmsProvider(env: Record<string, string | undefined>): {
  configured: boolean;
  provider: SmsProviderType;
} {
  const twilioSid = env.TWILIO_ACCOUNT_SID?.trim();
  const twilioToken = env.TWILIO_AUTH_TOKEN?.trim();
  const twilioFrom = env.TWILIO_PHONE_NUMBER?.trim();
  const twilioVerifySid = env.TWILIO_VERIFY_SERVICE_SID?.trim();
  const fast2smsKey = env.FAST2SMS_API_KEY?.trim();

  const validTwilioAccount =
    Boolean(twilioSid && /^AC[a-f0-9]{32}$/i.test(twilioSid)) &&
    Boolean(twilioToken && !isPlaceholderSecret(twilioToken) && twilioToken.length >= 20);

  if (validTwilioAccount && twilioVerifySid && /^VA[a-f0-9]{32}$/i.test(twilioVerifySid)) {
    return { configured: true, provider: 'twilio_verify' };
  }

  if (validTwilioAccount && twilioFrom && /^\+\d{8,15}$/.test(twilioFrom)) {
    return { configured: true, provider: 'twilio_sms' };
  }

  if (fast2smsKey && !isPlaceholderSecret(fast2smsKey) && fast2smsKey.length >= 20) {
    return { configured: true, provider: 'fast2sms' };
  }

  return { configured: false, provider: null };
}

