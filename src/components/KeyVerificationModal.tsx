import React from 'react';
import { CheckCircle2, KeyRound, Lock, RefreshCw, X } from 'lucide-react';
import type { ChatMessage } from '../types/index';

interface KeyVerificationModalProps {
  open: boolean;
  fingerprint: string;
  safetyNumber: string;
  createdAt: string;
  latestEncryptedMessage?: ChatMessage;
  onRotateKey: () => Promise<void>;
  onClose: () => void;
}

export const KeyVerificationModal: React.FC<KeyVerificationModalProps> = ({
  open,
  fingerprint,
  safetyNumber,
  createdAt,
  latestEncryptedMessage,
  onRotateKey,
  onClose,
}) => {
  const [rotating, setRotating] = React.useState(false);
  const [rotatedNotice, setRotatedNotice] = React.useState(false);
  const noticeTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  if (!open) return null;

  const handleRotate = async () => {
    setRotating(true);
    try {
      await onRotateKey();
      setRotatedNotice(true);
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = window.setTimeout(() => setRotatedNotice(false), 3000);
    } finally {
      setRotating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="e2ee-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#111827] border border-white/12 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center">
              <Lock className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <h2 id="e2ee-modal-title" className="font-display text-base font-semibold text-white">
                End-to-End Encryption Verification
              </h2>
              <p className="text-xs text-slate-400">
                Web Crypto API · ECDH P-256 + AES-256-GCM
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close encryption verification modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <p className="text-sm text-slate-300 leading-relaxed">
            Your browser derives an ephemeral <span className="font-mono text-emerald-300">AES-256-GCM</span>{' '}
            session key using <span className="font-mono text-indigo-300">ECDH P-256</span>. Every
            outgoing message is encrypted locally with a fresh 96-bit random IV before entering room
            state.
          </p>

          <div className="rounded-xl bg-[#0B0F19] border border-white/[0.08] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-emerald-400" />
                SHA-256 Session Key Fingerprint
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                Created {new Date(createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
            <p
              data-testid="e2ee-key-fingerprint"
              className="font-mono text-sm text-emerald-300 tracking-wider leading-relaxed break-all tabular-nums"
            >
              {fingerprint}
            </p>
            <div className="pt-2 border-t border-white/[0.06]">
              <p className="text-xs text-slate-400 mb-1">Safety Number (compare in person at handover)</p>
              <p className="font-mono text-sm text-slate-200 tracking-widest tabular-nums">
                {safetyNumber}
              </p>
            </div>
          </div>

          {latestEncryptedMessage?.encrypted && (
            <div className="rounded-xl bg-[#0B0F19] border border-white/[0.08] p-4 space-y-1.5">
              <p className="text-xs font-medium text-slate-300">Latest Encrypted Packet Proof</p>
              <p className="font-mono text-[11px] text-slate-400 break-all">
                IV: {latestEncryptedMessage.encrypted.iv}
              </p>
              <p className="font-mono text-[11px] text-indigo-300/90 break-all line-clamp-2">
                Ciphertext: {latestEncryptedMessage.encrypted.ciphertext}
              </p>
            </div>
          )}

          {rotatedNotice && (
            <div className="flex items-center gap-2 text-xs text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Fresh ECDH / AES-256-GCM session key generated.</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={handleRotate}
              disabled={rotating}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 text-xs font-medium text-slate-200 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${rotating ? 'animate-spin' : ''}`} />
              <span>{rotating ? 'Rotating Key…' : 'Rotate Session Key'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-medium text-white transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
