import React from 'react';
import { Clock, RotateCcw, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import type { UserProfile } from '../types/index';
import { resolveBanExpiryMs } from '../utils/moderation';

interface BanStatusScreenProps {
  open: boolean;
  user: UserProfile;
  banRemainingLabel?: string | null;
  onResetDemoStrikes: () => void;
  onClose: () => void;
}

export const BanStatusScreen: React.FC<BanStatusScreenProps> = ({
  open,
  user,
  banRemainingLabel,
  onResetDemoStrikes,
  onClose,
}) => {
  if (!open) return null;

  const expiresMs = resolveBanExpiryMs(user);
  const unlockTimeLabel = expiresMs
    ? new Date(expiresMs).toLocaleString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ban-status-title"
    >
      <div className="w-full max-w-xl rounded-2xl bg-[#111827] border border-white/12 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center border ${
                user.isBanned
                  ? 'bg-rose-500/15 border-rose-400/35'
                  : 'bg-emerald-500/15 border-emerald-400/30'
              }`}
            >
              {user.isBanned ? (
                <ShieldAlert className="w-4 h-4 text-rose-400" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
              )}
            </div>
            <div>
              <h2 id="ban-status-title" className="font-display text-base font-semibold text-white">
                {user.isBanned
                  ? '2-Day Posting Cooldown Active'
                  : 'GuardBot Moderation Standing'}
              </h2>
              <p className="text-xs text-slate-400 font-mono">
                {user.handle} · {user.strikes}/{user.maxStrikes} strikes recorded
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close GuardBot standing dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {user.isBanned ? (
            <div className="rounded-xl bg-rose-950/40 border border-rose-500/35 p-4 space-y-2.5 text-sm text-rose-100 leading-relaxed">
              <p>
                Your handle has accumulated <strong>3 of 3 GuardBot strikes</strong> and is paused
                from posting in CampusVault channels and encrypted DMs for{' '}
                <strong>2 days (48 hours)</strong>. You can message again automatically once the
                cooldown ends, and you may still browse study materials in the meantime.
              </p>
              <div className="pt-2 border-t border-rose-500/20 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-amber-200">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>Resumes in {banRemainingLabel || '2d 0h'}</span>
                </span>
                {unlockTimeLabel && (
                  <span className="text-rose-200/80">Unlocks {unlockTimeLabel}</span>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-[#0B0F19] border border-white/[0.08] p-4 text-sm text-slate-300 leading-relaxed">
              GuardBot screens messages using both an instant local profanity/harassment dictionary
              and Gemini semantic moderation. Reaching 3 strikes places your account on an automatic
              2-day posting cooldown before messaging resumes.
            </div>
          )}

          {/* Strike Log */}
          <div>
            <h3 className="text-xs font-medium text-slate-400 mb-2.5">
              Moderation Strike History
            </h3>
            {user.strikeHistory.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center rounded-xl border border-white/[0.06] bg-[#0B0F19]/60">
                No moderation strikes on this handle. Thank you for keeping CampusVault respectful.
              </p>
            ) : (
              <ol className="space-y-2.5" data-testid="strike-history-list">
                {user.strikeHistory.map((strike, idx) => (
                  <li
                    key={strike.id}
                    className="rounded-xl bg-[#0B0F19] border border-white/[0.08] p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono text-rose-300 font-medium">
                        Strike {idx + 1} · {strike.category.replace('_', ' ')}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {strike.source === 'gemini' ? 'Gemini AI' : 'Local filter'} ·{' '}
                        {new Date(strike.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">{strike.reason}</p>
                    <p className="text-[11px] font-mono text-slate-500 truncate">
                      Blocked excerpt: &ldquo;{strike.attemptedText}&rdquo;
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.07]">
            {user.strikes > 0 ? (
              <button
                type="button"
                onClick={onResetDemoStrikes}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-medium text-slate-200 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Demo Account Strikes
              </button>
            ) : (
              <span className="text-xs text-slate-500">3 strikes = 2-day cooldown</span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-medium text-white transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
