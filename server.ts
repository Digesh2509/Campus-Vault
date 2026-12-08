import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { checkLocalModeration } from './src/utils/moderation.ts';
import { detectSmsProvider, formatE164Phone, OtpSessionStore } from './src/utils/otp.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';
const otpStore = new OtpSessionStore();

function getSmsProviderStatus() {
  return detectSmsProvider(process.env);
}

async function dispatchRealSmsOtp(phoneE164: string, localDigits: string): Promise<{
  ok: boolean;
  provider?: string;
  error?: string;
  providerConfigured: boolean;
  retryAfterSec?: number;
}> {
  const status = getSmsProviderStatus();
  if (!status.configured || !status.provider) {
    return {
      ok: false,
      providerConfigured: false,
      error:
        'Live SMS delivery is not configured yet. Add Twilio (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_VERIFY_SERVICE_SID or TWILIO_PHONE_NUMBER) or FAST2SMS_API_KEY in Settings > Secrets.',
    };
  }

  const resendCheck = otpStore.canResend(phoneE164);
  if (!resendCheck.allowed) {
    return {
      ok: false,
      providerConfigured: true,
      retryAfterSec: resendCheck.retryAfterSec,
      error: `Please wait ${resendCheck.retryAfterSec}s before requesting another SMS.`,
    };
  }

  if (status.provider === 'twilio_verify') {
    const sid = process.env.TWILIO_ACCOUNT_SID!.trim();
    const token = process.env.TWILIO_AUTH_TOKEN!.trim();
    const verifySid = process.env.TWILIO_VERIFY_SERVICE_SID!.trim();
    const auth = Buffer.from(`${sid}:${token}`).toString('base64');

    const body = new URLSearchParams({ To: phoneE164, Channel: 'sms' });
    const resp = await fetch(
      `https://verify.twilio.com/v2/Services/${encodeURIComponent(verifySid)}/Verifications`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      }
    );

    if (!resp.ok) {
      const errData = (await resp.json().catch(() => ({}))) as { message?: string };
      return {
        ok: false,
        providerConfigured: true,
        error: errData.message || 'Twilio Verify failed to send the SMS code.',
      };
    }

    // Track cooldown timestamp locally too
    otpStore.issue(phoneE164);
    return { ok: true, provider: 'Twilio Verify', providerConfigured: true };
  }

  const code = otpStore.issue(phoneE164);

  if (status.provider === 'twilio_sms') {
    const sid = process.env.TWILIO_ACCOUNT_SID!.trim();
    const token = process.env.TWILIO_AUTH_TOKEN!.trim();
    const from = process.env.TWILIO_PHONE_NUMBER!.trim();
    const auth = Buffer.from(`${sid}:${token}`).toString('base64');

    const body = new URLSearchParams({
      To: phoneE164,
      From: from,
      Body: `Your CampusVault verification code is ${code}. It expires in 5 minutes.`,
    });

    const resp = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      }
    );

    if (!resp.ok) {
      const errData = (await resp.json().catch(() => ({}))) as { message?: string };
      return {
        ok: false,
        providerConfigured: true,
        error: errData.message || 'Twilio could not deliver the SMS. Check your sender number and trial verified numbers.',
      };
    }

    return { ok: true, provider: 'Twilio SMS', providerConfigured: true };
  }

  // Fast2SMS OTP route (primarily for Indian +91 numbers)
  const fast2smsKey = process.env.FAST2SMS_API_KEY!.trim();
  const resp = await fetch('https://www.fast2sms.com/dev/bulkV2', {
    method: 'POST',
    headers: {
      authorization: fast2smsKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      route: 'otp',
      variables_values: code,
      numbers: localDigits,
    }),
  });

  if (!resp.ok) {
    const errData = (await resp.json().catch(() => ({}))) as { message?: string | string[] };
    const msg = Array.isArray(errData.message) ? errData.message.join(' ') : errData.message;
    return {
      ok: false,
      providerConfigured: true,
      error: msg || 'Fast2SMS failed to send the SMS code.',
    };
  }

  return { ok: true, provider: 'Fast2SMS', providerConfigured: true };
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    const sms = getSmsProviderStatus();
    res.json({
      ok: true,
      service: 'CampusVault API',
      semanticModerationConfigured: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
      smsProviderConfigured: sms.configured,
    });
  });

  app.post('/api/auth/send-otp', async (req, res) => {
    const countryCode = typeof req.body?.countryCode === 'string' ? req.body.countryCode : '+91';
    const mobile = typeof req.body?.mobile === 'string' ? req.body.mobile : '';
    const phoneE164 = formatE164Phone(countryCode, mobile);

    if (!phoneE164) {
      res.status(400).json({
        ok: false,
        providerConfigured: getSmsProviderStatus().configured,
        error: 'Enter a valid country code and 10-digit mobile number.',
      });
      return;
    }

    try {
      const result = await dispatchRealSmsOtp(phoneE164, mobile.replace(/\D/g, ''));
      if (!result.ok) {
        res.status(result.providerConfigured ? (result.retryAfterSec ? 429 : 502) : 503).json(result);
        return;
      }
      res.json({
        ok: true,
        providerConfigured: true,
        provider: result.provider,
        expiresInSec: 300,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'SMS gateway network error';
      res.status(502).json({
        ok: false,
        providerConfigured: true,
        error: `Could not reach SMS provider: ${msg}`,
      });
    }
  });

  app.post('/api/auth/verify-otp', async (req, res) => {
    const countryCode = typeof req.body?.countryCode === 'string' ? req.body.countryCode : '+91';
    const mobile = typeof req.body?.mobile === 'string' ? req.body.mobile : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.replace(/\D/g, '') : '';
    const phoneE164 = formatE164Phone(countryCode, mobile);

    if (!phoneE164 || code.length !== 6) {
      res.status(400).json({
        valid: false,
        error: 'Enter a valid 6-digit verification code.',
      });
      return;
    }

    const status = getSmsProviderStatus();
    if (status.provider === 'twilio_verify') {
      try {
        const sid = process.env.TWILIO_ACCOUNT_SID!.trim();
        const token = process.env.TWILIO_AUTH_TOKEN!.trim();
        const verifySid = process.env.TWILIO_VERIFY_SERVICE_SID!.trim();
        const auth = Buffer.from(`${sid}:${token}`).toString('base64');

        const body = new URLSearchParams({ To: phoneE164, Code: code });
        const resp = await fetch(
          `https://verify.twilio.com/v2/Services/${encodeURIComponent(verifySid)}/VerificationCheck`,
          {
            method: 'POST',
            headers: {
              Authorization: `Basic ${auth}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: body.toString(),
          }
        );
        const data = (await resp.json().catch(() => ({}))) as { status?: string; message?: string };
        if (resp.ok && data.status === 'approved') {
          res.json({ valid: true });
          return;
        }
        res.status(400).json({
          valid: false,
          error: data.message || 'Incorrect or expired SMS verification code.',
        });
        return;
      } catch {
        res.status(502).json({
          valid: false,
          error: 'Could not reach Twilio Verify to check your code.',
        });
        return;
      }
    }

    const check = otpStore.verify(phoneE164, code);
    if (!check.valid) {
      res.status(400).json({ valid: false, error: check.reason });
      return;
    }

    res.json({ valid: true });
  });

  app.post('/api/moderate', async (req, res) => {
    const rawMessage = typeof req.body?.message === 'string' ? req.body.message : '';
    const channelName = typeof req.body?.channelName === 'string' ? req.body.channelName : 'campus-chat';

    if (!rawMessage.trim()) {
      res.status(400).json({
        allowed: false,
        category: 'spam',
        severity: 'low',
        reason: 'Message cannot be empty.',
        source: 'local',
        semanticChecked: false,
      });
      return;
    }

    if (rawMessage.length > 2000) {
      res.status(400).json({
        allowed: false,
        category: 'spam',
        severity: 'medium',
        reason: 'Message exceeds the 2,000-character channel limit.',
        source: 'local',
        semanticChecked: false,
      });
      return;
    }

    // 1. Fast deterministic local regex & profanity filter first
    const localResult = checkLocalModeration(rawMessage);
    if (!localResult.allowed) {
      res.json({
        allowed: false,
        category: localResult.category,
        severity: localResult.severity,
        reason: localResult.reason,
        source: 'local',
        semanticChecked: false,
      });
      return;
    }

    // 2. Gemini semantic toxicity & harassment screening
    const ai = createGeminiClient();
    if (!ai) {
      res.json({
        allowed: true,
        category: 'clean',
        severity: 'none',
        reason: 'Passed local GuardBot filter.',
        source: 'local',
        semanticChecked: false,
        warningNote: 'Semantic AI check skipped because GEMINI_API_KEY is not configured.',
      });
      return;
    }

    const moderationSchema = {
      type: Type.OBJECT,
      properties: {
        allowed: {
          type: Type.BOOLEAN,
          description: 'True if the message is safe for a supportive college community.',
        },
        category: {
          type: Type.STRING,
          description: 'One of: clean, profanity, harassment, spam, pii_leak, hate_speech',
        },
        severity: {
          type: Type.STRING,
          description: 'One of: none, low, medium, high',
        },
        reason: {
          type: Type.STRING,
          description: 'Short, calm explanation of why the message was allowed or blocked.',
        },
      },
      required: ['allowed', 'category', 'severity', 'reason'],
    };

    const systemInstruction = [
      'You are GuardBot, an automated safety moderator for CampusVault, an anonymous peer-to-peer college community designed for introverted students.',
      'Classify whether the message is safe to post.',
      'ALLOW normal academic questions, exam stress venting, polite requests for notes, study material handover coordination (like library or canteen pickup spots), and friendly encouragement.',
      'BLOCK messages containing: subtle or overt bullying, harassment, insults, shaming introverts or juniors, hate speech, profanity/masked slurs, threats, academic cheating spam, or doxxing attempts.',
      'Return strict JSON matching the schema. Keep the reason concise (under 18 words) and calm.',
    ].join(' ');

    const callModelWithTimeout = async (
      model: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite',
      timeoutMs: number
    ) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        return await ai.models.generateContent({
          model,
          contents: `Channel: ${channelName}\nStudent message to evaluate:\n"""${rawMessage}"""`,
          config: {
            abortSignal: controller.signal,
            thinkingConfig: {
              thinkingLevel:
                model === 'gemini-4-hydrogen' ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL,
            },
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: moderationSchema,
          },
        });
      } finally {
        clearTimeout(timer);
      }
    };

    try {
      let response;
      try {
        response = await callModelWithTimeout('gemini-4-hydrogen', 5000);
      } catch (primaryErr: unknown) {
        const primaryMsg = primaryErr instanceof Error ? primaryErr.message : '';
        console.warn('[GuardBot] Primary model busy, trying gemini-3.1-flash-lite:', primaryMsg);
        response = await callModelWithTimeout('gemini-3.1-flash-lite', 3500);
      }

      const rawText = (response.text ?? '{}')
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '');
      const parsed = JSON.parse(rawText);
      const validCategories = new Set(['clean', 'profanity', 'harassment', 'spam', 'pii_leak', 'hate_speech']);
      const validSeverities = new Set(['none', 'low', 'medium', 'high']);

      const allowed = typeof parsed.allowed === 'boolean' ? parsed.allowed : true;
      const category = validCategories.has(parsed.category) ? parsed.category : allowed ? 'clean' : 'harassment';
      const severity = validSeverities.has(parsed.severity) ? parsed.severity : allowed ? 'none' : 'medium';
      const reason =
        typeof parsed.reason === 'string' && parsed.reason.trim()
          ? parsed.reason.trim()
          : allowed
            ? 'Verified respectful by GuardBot semantic check.'
            : 'Blocked by GuardBot semantic safety filter.';

      res.json({
        allowed,
        category,
        severity,
        reason,
        source: 'gemini',
        semanticChecked: true,
      });
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Semantic moderation error';
      console.warn('[GuardBot] Gemini upstream busy, enforced local filter:', errorMessage);
      res.status(200).json({
        allowed: true,
        category: 'clean',
        severity: 'none',
        reason: 'Passed local GuardBot filter.',
        source: 'local',
        semanticChecked: false,
        warningNote: 'Verified by local GuardBot filter (AI semantic check temporarily busy).',
      });
    }
  });

  if (isProduction) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CampusVault server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CampusVault server:', err);
  process.exit(1);
});
