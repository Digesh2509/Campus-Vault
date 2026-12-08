import type { ModerationDecision } from '../types/index';
import { checkLocalModeration } from '../utils/moderation';

export async function moderateMessage(
  message: string,
  channelName: string
): Promise<ModerationDecision> {
  // Fast zero-latency local regex/profanity screen before network round-trip
  const localCheck = checkLocalModeration(message);
  if (!localCheck.allowed) {
    return {
      allowed: false,
      category: localCheck.category,
      severity: localCheck.severity,
      reason: localCheck.reason,
      source: 'local',
      semanticChecked: false,
    };
  }

  // Static hosts like GitHub Pages have no Express backend — complete immediately with local GuardBot
  if (typeof window !== 'undefined' && window.location.hostname.endsWith('github.io')) {
    return {
      allowed: true,
      category: 'clean',
      severity: 'none',
      reason: 'Verified by local GuardBot filter.',
      source: 'local',
      semanticChecked: false,
    };
  }

  // Server-side Gemini semantic toxicity check (/api/moderate)
  try {
    const response = await fetch('/api/moderate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, channelName }),
    });

    const data = (await response.json()) as Partial<ModerationDecision>;

    if (!response.ok) {
      return {
        allowed: data.allowed ?? true,
        category: data.category ?? 'clean',
        severity: data.severity ?? 'none',
        reason: data.reason ?? 'Passed local GuardBot check.',
        source: 'local',
        semanticChecked: false,
        warningNote:
          data.warningNote ?? 'Semantic moderation endpoint unavailable; local filter applied.',
      };
    }

    return {
      allowed: data.allowed ?? true,
      category: data.category ?? 'clean',
      severity: data.severity ?? 'none',
      reason: data.reason ?? 'Verified by GuardBot.',
      source: data.source ?? 'gemini',
      semanticChecked: data.semanticChecked ?? true,
      warningNote: data.warningNote,
    };
  } catch {
    return {
      allowed: true,
      category: 'clean',
      severity: 'none',
      reason: 'Passed local GuardBot filter.',
      source: 'local',
      semanticChecked: false,
      warningNote: 'Could not reach semantic moderation server; local GuardBot filter applied.',
    };
  }
}
