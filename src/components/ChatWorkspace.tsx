import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Box,
  Clock,
  CornerUpLeft,
  Eye,
  EyeOff,
  Hash,
  HelpCircle,
  Info,
  KeyRound,
  Lock,
  Menu,
  MessageSquare,
  Search,
  Send,
  Shield,
  ShieldAlert,
  Sparkles,
  ThumbsUp,
  Users,
  X,
} from 'lucide-react';
import type {
  Channel,
  ChatMessage,
  DirectThread,
  UserProfile,
} from '../types/index';
import { GeometricAvatar } from './Avatars';
import { DynamicWatermark } from './PrivacyShield';

interface ChatWorkspaceProps {
  user: UserProfile;
  banRemainingLabel?: string | null;
  activeChannel?: Channel;
  activeDm?: DirectThread;
  messages: ChatMessage[];
  keyFingerprint: string;
  isModerating: boolean;
  peerReplyingHandle?: string | null;
  moderationNotice: string | null;
  onDismissNotice: () => void;
  onSendMessage: (
    content: string,
    replyTo?: ChatMessage['replyTo']
  ) => Promise<void>;
  onToggleHelpful: (messageId: string) => void;
  onOpenKeyModal: () => void;
  onOpenBanStatus: () => void;
  onOpenQuickGuide: () => void;
  onJumpToMaterials: () => void;
  onJumpToVault3D: () => void;
  onStartQuickSeniorDm: () => void;
  onTriggerShieldPreview: () => void;
  onOpenMobileNav: () => void;
  onOpenMobilePeers: () => void;
}

export const ChatWorkspace: React.FC<ChatWorkspaceProps> = ({
  user,
  banRemainingLabel,
  activeChannel,
  activeDm,
  messages,
  keyFingerprint,
  isModerating,
  peerReplyingHandle,
  moderationNotice,
  onDismissNotice,
  onSendMessage,
  onToggleHelpful,
  onOpenKeyModal,
  onOpenBanStatus,
  onOpenQuickGuide,
  onJumpToMaterials,
  onJumpToVault3D,
  onStartQuickSeniorDm,
  onTriggerShieldPreview,
  onOpenMobileNav,
  onOpenMobilePeers,
}) => {
  const [draft, setDraft] = useState('');
  const [replyingTo, setReplyingTo] = useState<ChatMessage['replyTo'] | undefined>(undefined);
  const [expandedCipherIds, setExpandedCipherIds] = useState<Record<string, boolean>>({});
  const [showShieldInfo, setShowShieldInfo] = useState(false);
  const [showQuickStartCard, setShowQuickStartCard] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLInputElement>(null);
  const threadKey = activeDm?.id || activeChannel?.id || 'general-help';
  const prevThreadRef = useRef<string>(threadKey);
  const prevMsgCountRef = useRef<number>(messages.length);

  useEffect(() => {
    setReplyingTo(undefined);
    setSearchOpen(false);
    setSearchQuery('');
  }, [activeChannel?.id, activeDm?.id]);

  useEffect(() => {
    if (searchQuery.trim()) return;
    const threadChanged = prevThreadRef.current !== threadKey;
    const messageAppended = messages.length > prevMsgCountRef.current;

    if (threadChanged) {
      prevThreadRef.current = threadKey;
      prevMsgCountRef.current = messages.length;
      if (!activeDm && activeChannel?.slug === 'general-help' && showQuickStartCard) {
        scrollContainerRef.current?.scrollTo({ top: 0 });
      } else {
        endRef.current?.scrollIntoView({ behavior: 'auto' });
      }
      return;
    }

    if (messageAppended || peerReplyingHandle) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
    prevMsgCountRef.current = messages.length;
  }, [
    messages.length,
    peerReplyingHandle,
    threadKey,
    activeDm,
    activeChannel?.slug,
    showQuickStartCard,
    searchQuery,
  ]);

  const visibleMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) =>
        m.content.toLowerCase().includes(q) ||
        m.senderHandle.toLowerCase().includes(q)
    );
  }, [messages, searchQuery]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || isModerating || user.isBanned) return;
    const replyPayload = replyingTo;
    setDraft('');
    setReplyingTo(undefined);
    await onSendMessage(trimmed, replyPayload);
  };

  const toggleCipher = (id: string) => {
    setExpandedCipherIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const startReply = (msg: ChatMessage) => {
    setReplyingTo({
      id: msg.id,
      senderHandle: msg.senderHandle,
      excerpt: msg.content.slice(0, 90),
    });
    composerRef.current?.focus();
  };

  const roomTitle = activeDm ? activeDm.peerHandle : activeChannel?.name || '#general-help';
  const roomSubtitle = activeDm
    ? `Private encrypted DM · ${activeDm.peerDepartment}`
    : activeChannel?.description || '';

  const quickPrompts = useMemo(() => {
    if (activeDm) {
      return [
        'Still available to borrow?',
        'Best 10-min pickup slot?',
        'Any quick exam tips?',
      ];
    }
    switch (activeChannel?.slug) {
      case '1st-year-survival':
        return [
          'Quietest library floor?',
          'Tips for 1st-year labs?',
        ];
      case 'exam-notes':
        return [
          'Any formula sheets for midsems?',
          'Highest priority exam topics?',
        ];
      case 'lab-manuals':
        return [
          'Common Digital Systems viva Qs?',
          'Breadboard wiring checklist?',
        ];
      case 'ask-a-senior':
        return [
          'How did you pick electives?',
          'Quiet internship prep tips?',
        ];
      default:
        return [
          'Quietest study corner on campus?',
          'Sem 3 DSA notes to borrow?',
          'How do senior pickups work?',
        ];
    }
  }, [activeDm, activeChannel?.slug]);

  const fillComposer = (text: string) => {
    setDraft(text);
    composerRef.current?.focus();
  };

  return (
    <section
      aria-label={`Chat room ${roomTitle}`}
      className="flex-1 flex flex-col min-w-0 h-screen bg-[#0B0F19]/40 relative overflow-hidden"
    >
      {/* Top Room Header */}
      <header className="h-16 px-3.5 sm:px-5 lg:px-7 border-b border-white/[0.07] bg-[#0D1322]/84 flex items-center justify-between gap-2 sm:gap-3 shrink-0 z-20">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open channels sidebar"
            className="p-2 -ml-1.5 sm:-ml-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] lg:hidden shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
            {activeDm ? (
              <GeometricAvatar preset={activeDm.peerAvatarPreset} size="xs" />
            ) : (
              <Hash className="w-4 h-4 text-indigo-400 shrink-0" />
            )}
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-sm sm:text-base font-semibold text-white truncate">
                {roomTitle}
              </h1>
              <p className="text-xs text-slate-400 truncate hidden sm:block">{roomSubtitle}</p>
            </div>
          </div>
        </div>

        {/* Right Room & Security Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenQuickGuide}
            aria-label="Open How CampusVault Works guide"
            className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-400/25 text-xs font-medium text-indigo-200 transition-colors whitespace-nowrap shrink-0"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Guide</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSearchOpen((v) => !v);
              if (searchOpen) setSearchQuery('');
            }}
            aria-label="Search messages in this room"
            aria-expanded={searchOpen}
            className={`p-1.5 rounded-lg border transition-colors shrink-0 ${
              searchOpen
                ? 'bg-indigo-500/15 border-indigo-400/35 text-indigo-200'
                : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/10 text-slate-400 hover:text-white'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onOpenKeyModal}
            aria-label="Verify End-to-End Encryption key fingerprint"
            className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-400/25 text-xs font-medium text-emerald-300 transition-colors whitespace-nowrap shrink-0"
          >
            <Lock className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">End-to-End Encrypted</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowShieldInfo((v) => !v)}
              aria-expanded={showShieldInfo}
              aria-label="Privacy Shield information and test"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-xs text-slate-300 transition-colors whitespace-nowrap shrink-0"
            >
              <Shield className="w-3.5 h-3.5 text-indigo-400" />
              <span className="hidden md:inline">Privacy Shield</span>
            </button>

            {showShieldInfo && (
              <div
                role="dialog"
                aria-label="Privacy Shield technical notice"
                className="absolute right-0 mt-2 w-80 rounded-xl bg-[#111827] border border-white/15 p-4 shadow-2xl z-30"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                    Web-Layer Privacy Shield
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowShieldInfo(false)}
                    className="text-xs text-slate-400 hover:text-white"
                  >
                    Close
                  </button>
                </div>
                <p className="mt-2 text-xs text-slate-300 leading-relaxed">
                  Active protections: right-click &amp; selection blocking on sensitive surfaces,
                  dynamic handle watermark, PrintScreen / Cmd+Shift+3–5 interception, and auto-blur
                  on window focus loss.
                </p>
                <p className="mt-2 text-[11px] text-slate-400 leading-relaxed">
                  Browser limit note: Web apps cannot override native OS or external hardware
                  capture at the kernel level—the dynamic handle watermark deters camera capture.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setShowShieldInfo(false);
                    onTriggerShieldPreview();
                  }}
                  className="mt-3 w-full py-2 px-3 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/30 text-xs font-medium text-indigo-200 transition-colors"
                >
                  Preview Privacy Blur Overlay
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenMobilePeers}
            aria-label="Open online seniors and peers panel"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] xl:hidden shrink-0"
          >
            <Users className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Optional In-Room Search Bar */}
      {searchOpen && (
        <div className="px-4 lg:px-6 py-2.5 border-b border-white/[0.06] bg-[#0C111E]/85 flex items-center gap-2 z-20 shrink-0">
          <Search className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <label htmlFor="cv-room-search" className="sr-only">
            Filter messages in {roomTitle}
          </label>
          <input
            id="cv-room-search"
            type="search"
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search messages in ${roomTitle}…`}
            className="flex-1 bg-transparent text-xs text-white placeholder:text-slate-500 focus:outline-none"
          />
          {searchQuery && (
            <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
              {visibleMessages.length} match{visibleMessages.length === 1 ? '' : 'es'}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              setSearchOpen(false);
              setSearchQuery('');
            }}
            aria-label="Close room search"
            className="p-1 text-slate-400 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Protected Chat Stream + Dynamic Watermark */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto relative cv-protected-surface"
        style={{
          backgroundImage:
            'radial-gradient(ellipse 70% 35% at 50% 0%, rgba(99, 102, 241, 0.06), transparent 70%)',
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <DynamicWatermark handle={user.handle} />

        <div className="relative z-10 max-w-3xl mx-auto px-5 sm:px-8 py-7 space-y-6">
          {/* Interactive Quick-Start Strip for Beginners */}
          {!activeDm && activeChannel?.slug === 'general-help' && showQuickStartCard && !searchQuery && (
            <div className="rounded-2xl bg-[#111827]/90 border border-indigo-400/20 p-5 space-y-4 cv-3d-surface">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 text-indigo-400 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-white">
                      Quick Start — Tap anything below to jump right in
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      You&apos;re logged in as <span className="font-mono text-indigo-300">{user.handle}</span>. Your mobile number is always hidden.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowQuickStartCard(false)}
                  aria-label="Dismiss quick start card"
                  className="p-1 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-white/[0.06]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  aria-label="Ask in Chat — Prefill a question"
                  onClick={() =>
                    fillComposer('Hi everyone! Which library floor is quietest for exam prep?')
                  }
                  className="flex items-center gap-2.5 p-3 rounded-xl bg-[#0B0F19] hover:bg-indigo-500/12 border border-white/[0.08] hover:border-indigo-400/35 text-left cv-3d-press"
                >
                  <MessageSquare className="w-4 h-4 text-indigo-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">Ask in Chat</p>
                    <p className="text-[11px] text-slate-400 truncate">Prefill a question</p>
                  </div>
                </button>
                <button
                  type="button"
                  aria-label="Borrow Notes — Books and lab kits"
                  onClick={onJumpToMaterials}
                  className="flex items-center gap-2.5 p-3 rounded-xl bg-[#0B0F19] hover:bg-emerald-500/12 border border-white/[0.08] hover:border-emerald-400/35 text-left cv-3d-press"
                >
                  <BookOpen className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">Borrow Notes</p>
                    <p className="text-[11px] text-slate-400 truncate">Books &amp; lab kits</p>
                  </div>
                </button>
                <button
                  type="button"
                  aria-label="DM a Senior — Private 1-on-1 chat"
                  onClick={onStartQuickSeniorDm}
                  className="flex items-center gap-2.5 p-3 rounded-xl bg-[#0B0F19] hover:bg-indigo-500/12 border border-white/[0.08] hover:border-indigo-400/35 text-left cv-3d-press"
                >
                  <Lock className="w-4 h-4 text-indigo-300 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">DM a Senior</p>
                    <p className="text-[11px] text-slate-400 truncate">Private 1-on-1 chat</p>
                  </div>
                </button>
                <button
                  type="button"
                  aria-label="3D Campus Hub — Explore in 3D"
                  onClick={onJumpToVault3D}
                  className="flex items-center gap-2.5 p-3 rounded-xl bg-[#0B0F19] hover:bg-emerald-500/12 border border-emerald-400/20 hover:border-emerald-400/45 text-left cv-3d-press"
                >
                  <Box className="w-4 h-4 text-emerald-300 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">3D Campus Hub</p>
                    <p className="text-[11px] text-slate-400 truncate">Explore in 3D</p>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* Pinned Room Encryption Notice */}
          <div className="rounded-xl bg-[#111827]/75 border border-white/[0.07] px-4 py-3.5 flex items-start gap-3">
            <KeyRound className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div className="text-xs text-slate-400 leading-relaxed">
              <span className="text-slate-200 font-medium">
                {activeDm ? 'Private 1-on-1 E2EE channel' : activeChannel?.name}
              </span>{' '}
              · {activeChannel?.pinnedNotice || 'Direct handover messages are encrypted with AES-256-GCM before entering local state.'}{' '}
              <span className="font-mono text-slate-500">
                Key {keyFingerprint.slice(0, 14)}…
              </span>
            </div>
          </div>

          {/* Messages */}
          {visibleMessages.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-sm font-medium text-slate-300">
                {searchQuery ? 'No messages match your search.' : 'No messages in this room yet.'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {searchQuery
                  ? 'Try another keyword or clear the room search filter.'
                  : 'Tap a quick starter below or type a message to begin.'}
              </p>
            </div>
          ) : (
            <ol className="space-y-5" data-testid="chat-message-list">
              {visibleMessages.map((msg) => {
                const isOwn = msg.senderId === user.id;
                const isWarning = Boolean(msg.isSystemWarning);
                const isBot = msg.senderRole === 'bot';
                const showCipher = Boolean(expandedCipherIds[msg.id]);

                if (isWarning) {
                  return (
                    <li
                      key={msg.id}
                      role="status"
                      className="rounded-xl bg-rose-950/35 border border-rose-500/35 px-4 py-3.5"
                    >
                      <div className="flex items-start gap-3">
                        <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                            <span className="font-semibold text-rose-200">GuardBot Moderation</span>
                            <span aria-hidden="true" className="text-rose-400/60">·</span>
                            <span className="font-mono text-rose-300 tabular-nums">
                              Strike {msg.warningMeta?.strikeNumber}/{msg.warningMeta?.maxStrikes}
                            </span>
                            <span aria-hidden="true" className="text-rose-400/60">·</span>
                            <span className="font-mono text-rose-300/80 tabular-nums">
                              {msg.timestamp}
                            </span>
                          </div>
                          <p className="mt-1 text-sm text-rose-100/90 leading-relaxed">
                            {msg.content}
                          </p>
                          {(msg.warningMeta?.banExpiresAt ||
                            (msg.warningMeta &&
                              msg.warningMeta.strikeNumber >= msg.warningMeta.maxStrikes)) && (
                            <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-mono text-amber-200/90">
                              <Clock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                              <span>
                                {msg.warningMeta?.banExpiresAt
                                  ? `Messaging resumes automatically after 2 days (${new Date(
                                      msg.warningMeta.banExpiresAt
                                    ).toLocaleString([], {
                                      month: 'short',
                                      day: 'numeric',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}).`
                                  : 'Messaging resumes automatically after the 2-day (48h) cooldown.'}
                              </span>
                            </p>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                }

                return (
                  <li
                    key={msg.id}
                    className="group flex items-start gap-3.5 rounded-xl px-2.5 py-2 -mx-2.5 hover:bg-white/[0.025] transition-colors"
                  >
                    <GeometricAvatar
                      preset={msg.senderAvatarPreset}
                      customUrl={msg.senderCustomAvatar}
                      size="sm"
                      isBot={isBot}
                      alt={msg.senderHandle}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span
                          className={`text-sm font-mono font-medium ${
                            isBot
                              ? 'text-emerald-300'
                              : isOwn
                                ? 'text-indigo-300'
                                : 'text-slate-100'
                          }`}
                        >
                          {msg.senderHandle}
                        </span>
                        {msg.senderRole === 'senior' && (
                          <span className="text-xs text-emerald-400/90">
                            Verified Senior{msg.senderYearLabel ? ` · ${msg.senderYearLabel}` : ''}
                          </span>
                        )}
                        {msg.senderRole === 'student' && msg.senderYearLabel && (
                          <span className="text-xs text-slate-500">{msg.senderYearLabel}</span>
                        )}
                        {isBot && (
                          <span className="text-xs text-emerald-400/80">AI Moderator</span>
                        )}
                        <span aria-hidden="true" className="text-slate-600 text-xs">·</span>
                        <time className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {msg.timestamp}
                        </time>
                        {msg.encrypted && (
                          <button
                            type="button"
                            onClick={() => toggleCipher(msg.id)}
                            aria-label={
                              showCipher
                                ? `Hide AES-GCM ciphertext for message from ${msg.senderHandle}`
                                : `Inspect AES-GCM ciphertext for message from ${msg.senderHandle}`
                            }
                            className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-emerald-300 transition-colors ml-1"
                          >
                            {showCipher ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                            <span>{showCipher ? 'Hide cipher' : 'AES-GCM'}</span>
                          </button>
                        )}
                      </div>

                      {/* Reply Reference */}
                      {msg.replyTo && (
                        <div className="mt-1.5 mb-1 rounded-lg bg-[#111827] border border-white/[0.07] px-2.5 py-1.5 text-xs text-slate-400 flex items-center gap-1.5">
                          <CornerUpLeft className="w-3 h-3 text-indigo-400 shrink-0" />
                          <span className="font-mono text-slate-300 shrink-0">
                            {msg.replyTo.senderHandle}
                          </span>
                          <span className="truncate">{msg.replyTo.excerpt}</span>
                        </div>
                      )}

                      <p className="mt-1 text-[15px] text-slate-200 leading-relaxed break-words">
                        {msg.content}
                      </p>

                      {/* Quiet Action Bar: Silent Helpful + Reply */}
                      {!isBot && (
                        <div className="mt-1.5 flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => onToggleHelpful(msg.id)}
                            aria-pressed={Boolean(msg.helpfulByMe)}
                            aria-label={`Mark message from ${msg.senderHandle} as helpful`}
                            className={`inline-flex items-center gap-1 text-[11px] transition-colors ${
                              msg.helpfulByMe
                                ? 'text-emerald-300 font-medium'
                                : 'text-slate-500 hover:text-slate-300'
                            }`}
                          >
                            <ThumbsUp className="w-3 h-3" />
                            <span className="tabular-nums">
                              Helpful{msg.helpfulCount ? ` · ${msg.helpfulCount}` : ''}
                            </span>
                          </button>
                          {!user.isBanned && (
                            <button
                              type="button"
                              onClick={() => startReply(msg)}
                              aria-label={`Reply to ${msg.senderHandle}`}
                              className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-300 transition-colors opacity-80 group-hover:opacity-100"
                            >
                              <CornerUpLeft className="w-3 h-3" />
                              <span>Reply</span>
                            </button>
                          )}
                        </div>
                      )}

                      {showCipher && msg.encrypted && (
                        <div className="mt-2 rounded-lg bg-[#0D1322] border border-emerald-500/20 p-2.5 font-mono text-[11px] text-emerald-300/80 space-y-1 break-all">
                          <div>
                            <span className="text-slate-500">ALG:</span> {msg.encrypted.algorithm}{' '}
                            <span className="text-slate-500 ml-2">IV:</span> {msg.encrypted.iv}
                          </div>
                          <div>
                            <span className="text-slate-500">CIPHER:</span> {msg.encrypted.ciphertext}
                          </div>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          {peerReplyingHandle && (
            <p className="text-xs font-mono text-indigo-300/80 pl-11">
              {peerReplyingHandle} is encrypting a reply…
            </p>
          )}

          <div ref={endRef} />
        </div>
      </div>

      {/* Composer / Ban Banner */}
      <div className="px-5 sm:px-8 py-4 border-t border-white/[0.07] bg-[#0D1322]/84 shrink-0 z-20">
        <div className="max-w-3xl mx-auto">
          {moderationNotice && !user.isBanned && (
            <div className="mb-2.5 flex items-center justify-between gap-2 text-xs text-slate-400">
              <span>{moderationNotice}</span>
              <button
                type="button"
                onClick={onDismissNotice}
                aria-label="Dismiss moderation notice"
                className="text-slate-500 hover:text-slate-300"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {replyingTo && !user.isBanned && (
            <div className="mb-2.5 rounded-lg bg-[#111827] border border-white/[0.08] px-3 py-2 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0 text-slate-400">
                <CornerUpLeft className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                <span className="shrink-0">
                  Replying to <span className="font-mono text-slate-200">{replyingTo.senderHandle}</span>:
                </span>
                <span className="truncate">{replyingTo.excerpt}</span>
              </div>
              <button
                type="button"
                onClick={() => setReplyingTo(undefined)}
                aria-label="Cancel reply"
                className="text-slate-400 hover:text-white shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* One-Click Interactive Prompt Starters when draft is empty */}
          {!user.isBanned && !draft && !replyingTo && (
            <div className="mb-2.5 flex items-center gap-2 overflow-x-auto pb-0.5">
              <span className="text-[11px] text-slate-500 shrink-0">Quick ask:</span>
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => fillComposer(prompt)}
                  className="px-2.5 py-1 rounded-lg bg-white/[0.03] hover:bg-indigo-500/15 border border-white/[0.08] hover:border-indigo-400/30 text-[11px] text-slate-300 hover:text-indigo-200 transition-colors whitespace-nowrap shrink-0"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          {user.isBanned ? (
            <div className="rounded-xl bg-rose-950/40 border border-rose-500/35 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-sm text-rose-200">
                <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                <span>
                  Posting suspended for 2 days — you can message again in{' '}
                  <strong className="font-mono text-amber-200 tabular-nums">
                    {banRemainingLabel || '2d 0h'}
                  </strong>
                  .
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenBanStatus}
                className="px-3.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/35 text-xs font-medium text-rose-100 transition-colors whitespace-nowrap shrink-0"
              >
                View Cooldown
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex items-center gap-2.5">
              <label htmlFor="cv-chat-composer" className="sr-only">
                Message {roomTitle}
              </label>
              <input
                ref={composerRef}
                id="cv-chat-composer"
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                disabled={isModerating}
                placeholder={`Type a message in ${roomTitle}…`}
                className="flex-1 rounded-xl bg-[#111827] border border-white/10 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-60 transition-colors"
              />
              <button
                type="submit"
                disabled={!draft.trim() || isModerating}
                aria-label="Send encrypted message"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:bg-slate-800 disabled:text-slate-500 text-white text-sm font-medium px-5 py-3 transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" />
                <span>{isModerating ? 'Checking…' : 'Send'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
};
