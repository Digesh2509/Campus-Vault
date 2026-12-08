import React from 'react';
import {
  BookOpen,
  Box,
  Hash,
  Lock,
  LogOut,
  MessageSquare,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  Channel,
  DirectThread,
  UserProfile,
  WorkspaceView,
} from '../types/index';
import { GeometricAvatar } from './Avatars';

interface LeftSidebarProps {
  user: UserProfile;
  banRemainingLabel?: string | null;
  channels: Channel[];
  dmThreads: DirectThread[];
  activeView: WorkspaceView;
  activeThreadId: string;
  materialCount: number;
  onSelectChannel: (channelId: string) => void;
  onSelectDm: (dmId: string) => void;
  onRemoveDm: (dmId: string) => void;
  onSelectMaterialsView: () => void;
  onSelectVault3DView: () => void;
  onOpenBanStatus: () => void;
  onOpenProfile: () => void;
  onSignOut: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  user,
  banRemainingLabel,
  channels,
  dmThreads,
  activeView,
  activeThreadId,
  materialCount,
  onSelectChannel,
  onSelectDm,
  onRemoveDm,
  onSelectMaterialsView,
  onSelectVault3DView,
  onOpenBanStatus,
  onOpenProfile,
  onSignOut,
  mobileOpen = false,
  onCloseMobile,
}) => {
  const sidebarBody = (
    <div className="flex flex-col h-full bg-[#0E1424]/78 border-r border-white/[0.07]">
      {/* Brand Bar */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/[0.07] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center shrink-0">
            <Lock className="w-3.5 h-3.5 text-indigo-400" />
          </div>
          <span className="font-display font-bold text-base tracking-tight text-white truncate">
            CampusVault
          </span>
        </div>
        {mobileOpen && onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation sidebar"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] lg:hidden"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Primary Workspace Switch */}
      <div className="p-3 border-b border-white/[0.06]">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#0B0F19] border border-white/[0.06]">
          <button
            type="button"
            onClick={() => {
              if (activeView !== 'chat') onSelectChannel(activeThreadId || channels[0].id);
            }}
            className={`flex items-center justify-center gap-1 py-2 px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              activeView === 'chat'
                ? 'bg-indigo-500/20 text-indigo-200 border border-indigo-400/30'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 shrink-0" />
            <span>Chat</span>
          </button>
          <button
            type="button"
            onClick={onSelectMaterialsView}
            aria-label="Study Materials"
            className={`flex items-center justify-center gap-1 py-2 px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              activeView === 'materials'
                ? 'bg-indigo-500/20 text-indigo-200 border border-indigo-400/30'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>Notes</span>
          </button>
          <button
            type="button"
            onClick={onSelectVault3DView}
            aria-label="3D Spatial Hub"
            className={`flex items-center justify-center gap-1 py-2 px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              activeView === 'vault3d'
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <Box className="w-3.5 h-3.5 shrink-0" />
            <span>3D Hub</span>
          </button>
        </div>
      </div>

      {/* Scrollable Channels & DMs */}
      <nav aria-label="Campus channels and encrypted direct messages" className="flex-1 overflow-y-auto px-3.5 py-5 space-y-7">
        {/* Channels */}
        <div>
          <div className="px-2 mb-2 flex items-center justify-between text-xs font-medium text-slate-400">
            <span>Campus Channels</span>
            <span className="font-mono text-[11px] text-slate-500 tabular-nums">{channels.length}</span>
          </div>
          <ul className="space-y-0.5">
            {channels.map((ch) => {
              const isActive = activeView === 'chat' && activeThreadId === ch.id;
              return (
                <li key={ch.id}>
                  <button
                    type="button"
                    onClick={() => onSelectChannel(ch.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-sm transition-colors text-left ${
                      isActive
                        ? 'bg-indigo-500/15 text-white font-medium border border-indigo-400/25'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04] border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Hash className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-indigo-400' : 'text-slate-500'}`} />
                      <span className="truncate">{ch.slug}</span>
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                      {ch.memberCount}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Direct DMs (account-specific & closable) */}
        <div>
          <div className="px-2 mb-2 flex items-center justify-between text-xs font-medium text-slate-400">
            <span>Encrypted DMs</span>
            <span className="font-mono text-[11px] text-slate-500 tabular-nums">{dmThreads.length}</span>
          </div>
          {dmThreads.length === 0 ? (
            <p className="px-2.5 py-2 text-xs text-slate-500 leading-relaxed">
              No active DMs for this account. Select a senior or peer to start a specific private thread.
            </p>
          ) : (
            <ul className="space-y-1">
              {dmThreads.map((dm) => {
                const isActive = activeView === 'chat' && activeThreadId === dm.id;
                return (
                  <li key={dm.id} className="group relative flex items-center">
                    <button
                      type="button"
                      onClick={() => onSelectDm(dm.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`w-full flex items-center gap-2.5 pl-2.5 pr-8 py-2 rounded-lg text-left transition-colors ${
                        isActive
                          ? 'bg-emerald-500/12 text-white border border-emerald-400/25'
                          : 'text-slate-300 hover:bg-white/[0.04] border border-transparent'
                      }`}
                    >
                      <GeometricAvatar preset={dm.peerAvatarPreset} size="xs" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-mono truncate text-slate-200">{dm.peerHandle}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {dm.relatedMaterialTitle || dm.peerDepartment}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveDm(dm.id);
                      }}
                      aria-label={`Close DM with ${dm.peerHandle}`}
                      title="Close private DM"
                      className="absolute right-1.5 p-1 rounded-md text-slate-500 hover:text-rose-300 hover:bg-white/[0.08] opacity-70 group-hover:opacity-100 focus:opacity-100 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Quick Material Exchange Shortcut */}
        <div className="px-2 pt-2 border-t border-white/[0.06]">
          <button
            type="button"
            onClick={onSelectMaterialsView}
            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-slate-300 hover:text-white hover:bg-white/[0.04] transition-colors"
          >
            <span className="flex items-center gap-2 whitespace-nowrap min-w-0 truncate">
              <BookOpen className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">Material Exchange</span>
            </span>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums whitespace-nowrap shrink-0">
              {materialCount} items
            </span>
          </button>
        </div>
      </nav>

      {/* GuardBot Standing Summary */}
      <div className="px-3 pb-2">
        <button
          type="button"
          onClick={onOpenBanStatus}
          className={`w-full rounded-xl p-3 text-left border transition-colors ${
            user.isBanned
              ? 'bg-rose-950/40 border-rose-500/40 hover:bg-rose-950/60'
              : user.strikes > 0
                ? 'bg-amber-950/30 border-amber-500/30 hover:bg-amber-950/45'
                : 'bg-[#111827] border-white/[0.07] hover:border-white/15'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-medium text-slate-200 whitespace-nowrap">
              {user.isBanned || user.strikes > 0 ? (
                <ShieldAlert className={`w-3.5 h-3.5 shrink-0 ${user.isBanned ? 'text-rose-400' : 'text-amber-400'}`} />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
              )}
              <span>GuardBot</span>
            </span>
            <span
              data-testid="guardbot-strike-count"
              className={`font-mono text-xs tabular-nums whitespace-nowrap shrink-0 ${
                user.isBanned
                  ? 'text-rose-300 font-semibold'
                  : user.strikes > 0
                    ? 'text-amber-300 font-semibold'
                    : 'text-emerald-300'
              }`}
            >
              {user.strikes}/{user.maxStrikes} strikes
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            {user.isBanned
              ? `2-day cooldown · resumes in ${banRemainingLabel || '2d 0h'}`
              : user.strikes > 0
                ? 'Keep channels respectful. 3rd strike triggers 2-day cooldown.'
                : 'Clean standing · AI & local filter active'}
          </p>
        </button>
      </div>

      {/* User Identity Footer */}
      <div className="p-3 border-t border-white/[0.07] bg-[#0B0F19]/70 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenProfile}
          aria-label={`Edit anonymous identity for ${user.handle}`}
          className="flex items-center gap-2.5 min-w-0 flex-1 rounded-lg p-1 -m-1 hover:bg-white/[0.05] transition-colors text-left"
        >
          <GeometricAvatar
            preset={user.avatarPreset}
            customUrl={user.customAvatarDataUrl}
            size="sm"
            alt={user.handle}
          />
          <div className="min-w-0">
            <p className="text-xs font-mono font-medium text-white truncate">{user.handle}</p>
            <p className="text-[11px] text-slate-500 truncate">
              {user.yearLabel} · {user.department}
            </p>
          </div>
        </button>
        <button
          type="button"
          onClick={onSignOut}
          aria-label="Sign out of CampusVault"
          title="Sign out"
          className="p-2 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-white/[0.06] transition-colors shrink-0"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent left column */}
      <aside className="hidden lg:block w-[276px] shrink-0 h-screen sticky top-0">
        {sidebarBody}
      </aside>

      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[280px] max-w-[85vw] h-full shadow-2xl">
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
};
