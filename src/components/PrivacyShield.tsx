import React, { useEffect, useMemo, useState } from 'react';
import { Eye, Info, ShieldAlert } from 'lucide-react';

interface DynamicWatermarkProps {
  handle: string;
}

export const DynamicWatermark: React.FC<DynamicWatermarkProps> = ({ handle }) => {
  const [stamp, setStamp] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setStamp(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    }, 30_000);
    return () => window.clearInterval(id);
  }, []);

  const watermarkDataUri = useMemo(() => {
    const label = `${handle} · ${stamp} · CampusVault`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="340" height="200" viewBox="0 0 340 200">
      <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" transform="rotate(-24 170 100)" fill="rgba(148,163,184,0.065)" font-family="JetBrains Mono, monospace" font-size="11" letter-spacing="1.2">${label}</text>
    </svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }, [handle, stamp]);

  return (
    <div
      aria-hidden="true"
      data-testid="privacy-watermark"
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
      style={{
        backgroundImage: watermarkDataUri,
        backgroundRepeat: 'repeat',
      }}
    />
  );
};

interface PrivacyShieldGuardProps {
  enabled: boolean;
  forcedActive: boolean;
  viewerHandle: string;
  onDismissForced: () => void;
  children: React.ReactNode;
}

export const PrivacyShieldGuard: React.FC<PrivacyShieldGuardProps> = ({
  enabled,
  forcedActive,
  viewerHandle,
  onDismissForced,
  children,
}) => {
  const [autoShieldReason, setAutoShieldReason] = useState<string | null>(null);
  const [showLimitNote, setShowLimitNote] = useState(false);

  useEffect(() => {
    if (!enabled) return;

    let userInteracted = false;
    const markInteracted = () => {
      userInteracted = true;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const isPrintScreen = e.key === 'PrintScreen';
      const isWinSnip = (e.ctrlKey || e.metaKey) && e.shiftKey && key === 's';
      const isMacShot = e.metaKey && e.shiftKey && (key === '3' || key === '4' || key === '5');

      if (isPrintScreen || isWinSnip || isMacShot) {
        e.preventDefault();
        setAutoShieldReason('Screen capture shortcut detected');
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        setAutoShieldReason('Tab moved to background');
      }
    };

    const handleWindowBlur = () => {
      if (userInteracted) {
        setAutoShieldReason('Window focus lost');
      }
    };

    const handleWindowFocus = () => {
      // Automatically release blur caused by tab switch/focus loss once window regains focus
      setAutoShieldReason((prev) =>
        prev === 'Tab moved to background' || prev === 'Window focus lost' ? null : prev
      );
    };

    window.addEventListener('pointerdown', markInteracted, { passive: true });
    window.addEventListener('keydown', markInteracted, { passive: true });
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      window.removeEventListener('pointerdown', markInteracted);
      window.removeEventListener('keydown', markInteracted);
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [enabled]);

  const isShielded = forcedActive || Boolean(autoShieldReason);
  const activeReason = forcedActive
    ? 'Manual Privacy Shield preview active'
    : autoShieldReason || 'Capture attempt detected';

  const handleResume = () => {
    setAutoShieldReason(null);
    onDismissForced();
  };

  return (
    <div className="relative min-h-screen">
      <div className={isShielded ? 'blur-2xl scale-[0.99] transition-all duration-150 pointer-events-none select-none' : 'transition-all duration-150'}>
        {children}
      </div>

      {isShielded && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="privacy-shield-heading"
          data-testid="privacy-shield-overlay"
          className="fixed inset-0 z-[100] bg-[#060912]/88 backdrop-blur-2xl flex items-center justify-center p-6"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#111827] border border-indigo-400/25 p-7 text-center shadow-2xl space-y-5">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-6 h-6 text-indigo-300" />
            </div>

            <div>
              <h2
                id="privacy-shield-heading"
                className="font-display text-lg font-bold text-white"
              >
                Privacy Shield Active — Screenshots Restricted
              </h2>
              <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                CampusVault blurred your workspace ({activeReason}) to protect anonymous peer
                conversations and study photos.
              </p>
              <p className="mt-2 font-mono text-xs text-slate-500">
                Session watermark bound to {viewerHandle}
              </p>
            </div>

            <div className="pt-1 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleResume}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-medium px-4 py-2.5 transition-colors"
              >
                <Eye className="w-4 h-4" />
                Resume CampusVault Session
              </button>

              <button
                type="button"
                onClick={() => setShowLimitNote((v) => !v)}
                aria-expanded={showLimitNote}
                className="inline-flex items-center justify-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 py-1"
              >
                <Info className="w-3.5 h-3.5" />
                <span>About browser OS-level limits</span>
              </button>

              {showLimitNote && (
                <p className="text-left text-xs text-slate-400 bg-[#0B0F19] border border-white/[0.07] rounded-xl p-3 leading-relaxed">
                  Browsers cannot block native operating-system screen capture APIs or external
                  cameras. CampusVault combines viewport focus-blur, shortcut interception,
                  right-click/drag locks, and a dynamic viewer handle watermark as maximum web-layer
                  deterrence.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
