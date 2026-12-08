import React from 'react';
import {
  BookOpen,
  Lock,
  MessageSquare,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';

interface QuickGuideModalProps {
  open: boolean;
  onClose: () => void;
  onJumpToChat: () => void;
  onJumpToMaterials: () => void;
  onMessageFirstSenior: () => void;
  onPreviewShield: () => void;
}

export const QuickGuideModal: React.FC<QuickGuideModalProps> = ({
  open,
  onClose,
  onJumpToChat,
  onJumpToMaterials,
  onMessageFirstSenior,
  onPreviewShield,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-guide-title"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-[#111827] border border-white/12 shadow-2xl overflow-hidden">
        <div className="px-6 py-5 border-b border-white/[0.08] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-indigo-300" />
            </div>
            <div>
              <h2 id="quick-guide-title" className="font-display text-lg font-semibold text-white">
                How CampusVault Works
              </h2>
              <p className="text-xs text-slate-400">
                Simple, anonymous, and built so anyone can use it in seconds.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close CampusVault guide"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[75vh] overflow-y-auto">
          <div className="rounded-2xl bg-[#0B0F19] border border-white/[0.08] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-center">
                <MessageSquare className="w-4 h-4 text-indigo-300" />
              </div>
              <h3 className="font-display text-sm font-semibold text-white">
                1. Ask Freely in Campus Channels
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Pick any channel on the left like <strong className="text-slate-200">#general-help</strong> or{' '}
                <strong className="text-slate-200">#exam-notes</strong>. Only your anonymous username is shown — never your phone number.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onJumpToChat();
              }}
              className="w-full py-2 px-3 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/30 text-xs font-medium text-indigo-200 transition-colors"
            >
              Go to Campus Chat
            </button>
          </div>

          <div className="rounded-2xl bg-[#0B0F19] border border-white/[0.08] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/25 flex items-center justify-center">
                <BookOpen className="w-4 h-4 text-emerald-300" />
              </div>
              <h3 className="font-display text-sm font-semibold text-white">
                2. Borrow Senior Notes &amp; Lab Kits
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Browse textbooks, handwritten notes, drafters, and lab kits shared by seniors. Save items for later or message a senior for campus pickup.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onJumpToMaterials();
              }}
              className="w-full py-2 px-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-xs font-medium text-emerald-200 transition-colors"
            >
              Browse Study Materials
            </button>
          </div>

          <div className="rounded-2xl bg-[#0B0F19] border border-white/[0.08] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-center">
                <Lock className="w-4 h-4 text-indigo-300" />
              </div>
              <h3 className="font-display text-sm font-semibold text-white">
                3. Private 1-on-1 Senior DMs
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Click any senior on the right to start a private encrypted chat. Your DMs belong only to your account and can be closed anytime with the × button.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onMessageFirstSenior();
              }}
              className="w-full py-2 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-medium text-slate-200 transition-colors"
            >
              Start a Senior DM
            </button>
          </div>

          <div className="rounded-2xl bg-[#0B0F19] border border-white/[0.08] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/25 flex items-center justify-center">
                <Shield className="w-4 h-4 text-emerald-300" />
              </div>
              <h3 className="font-display text-sm font-semibold text-white">
                4. Safe Space &amp; Privacy Shield
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                GuardBot blocks rude messages (3 strikes = 2-day cooldown), and Privacy Shield blurs your screen automatically if you switch tabs.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onPreviewShield();
              }}
              className="w-full py-2 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-medium text-slate-200 transition-colors"
            >
              Try Privacy Shield Preview
            </button>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-white/[0.07] flex items-center justify-between gap-4 bg-[#0D1322]">
          <p className="text-xs text-slate-400">
            Tip: Click your username in the bottom-left anytime to update your avatar or year.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-semibold text-white transition-colors shrink-0"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};
