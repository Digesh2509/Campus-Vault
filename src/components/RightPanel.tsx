import React, { useState } from 'react';
import {
  Bookmark,
  Clock,
  Lock,
  MapPin,
  MessageSquare,
  ShieldCheck,
  X,
  ZoomIn,
} from 'lucide-react';
import type {
  MaterialListing,
  PeerMember,
  UserProfile,
  WorkspaceView,
} from '../types/index';
import { GeometricAvatar } from './Avatars';
import { SafeMaterialImage } from './MaterialsBoard';
import { DynamicWatermark } from './PrivacyShield';

interface RightPanelProps {
  user: UserProfile;
  activeView: WorkspaceView;
  peers: PeerMember[];
  selectedMaterial: MaterialListing | null;
  isSelectedBookmarked?: boolean;
  onToggleBookmark?: (materialId: string) => void;
  onMessagePeer: (peer: {
    id: string;
    handle: string;
    avatarPreset: PeerMember['avatarPreset'];
    role: 'senior' | 'student';
    department: string;
    relatedMaterialId?: string;
    relatedMaterialTitle?: string;
  }) => void;
  onClearMaterial?: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const RightPanel: React.FC<RightPanelProps> = ({
  user,
  activeView,
  peers,
  selectedMaterial,
  isSelectedBookmarked = false,
  onToggleBookmark,
  onMessagePeer,
  onClearMaterial,
  mobileOpen = false,
  onCloseMobile,
}) => {
  const [zoomedPhoto, setZoomedPhoto] = useState(false);

  const showMaterialDetails = activeView === 'materials' && Boolean(selectedMaterial);
  const seniors = peers.filter((p) => p.role === 'senior');
  const students = peers.filter((p) => p.role === 'student');

  const panelBody = (
    <div className="flex flex-col h-full bg-[#0E1424]/78 border-l border-white/[0.07]">
      {showMaterialDetails && selectedMaterial ? (
        <>
          <div className="h-16 px-5 border-b border-white/[0.07] flex items-center justify-between gap-2 shrink-0">
            <span className="font-display text-sm font-semibold text-white">
              Material Details
            </span>
            <div className="flex items-center gap-1">
              {onClearMaterial && (
                <button
                  type="button"
                  onClick={onClearMaterial}
                  aria-label="Close material details drawer"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div
            className="flex-1 overflow-y-auto p-4 space-y-5 cv-protected-surface"
            onContextMenu={(e) => e.preventDefault()}
          >
            {/* High-Res Protected Photo with Zoom */}
            <div className="relative aspect-[4/3] rounded-xl overflow-hidden border border-white/10 bg-[#0B0F19] group">
              <SafeMaterialImage
                src={selectedMaterial.imageUrl}
                alt={selectedMaterial.title}
                title={selectedMaterial.title}
              />
              <DynamicWatermark handle={user.handle} />
              <button
                type="button"
                onClick={() => setZoomedPhoto(true)}
                aria-label={`Zoom protected photo of ${selectedMaterial.title}`}
                className="absolute bottom-2.5 right-2.5 z-20 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0B0F19]/90 hover:bg-[#0B0F19] border border-white/15 text-[11px] font-medium text-slate-100 transition-colors"
              >
                <ZoomIn className="w-3.5 h-3.5 text-indigo-300" />
                <span>Inspect</span>
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-400">
                  <span className="text-indigo-300 font-medium">{selectedMaterial.semester}</span>
                  {' · '}
                  <span>{selectedMaterial.condition}</span>
                </p>
                {onToggleBookmark && (
                  <button
                    type="button"
                    onClick={() => onToggleBookmark(selectedMaterial.id)}
                    aria-pressed={isSelectedBookmarked}
                    aria-label={isSelectedBookmarked ? 'Remove bookmark' : 'Save material'}
                    className={`inline-flex items-center gap-1 text-xs transition-colors ${
                      isSelectedBookmarked
                        ? 'text-indigo-300 font-medium'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Bookmark className={`w-3.5 h-3.5 ${isSelectedBookmarked ? 'fill-current' : ''}`} />
                    <span>{isSelectedBookmarked ? 'Saved' : 'Save'}</span>
                  </button>
                )}
              </div>
              <p className="mt-1 font-mono text-xs text-emerald-300">
                {selectedMaterial.priceLabel}
              </p>
              <h2 className="mt-2 font-display text-base font-semibold text-white leading-snug">
                {selectedMaterial.title}
              </h2>
              <p className="mt-1 text-xs text-slate-400">{selectedMaterial.subject}</p>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">
              {selectedMaterial.description}
            </p>

            {/* Campus Handover Info */}
            <div className="rounded-xl bg-[#111827] border border-white/[0.08] p-3.5 space-y-3">
              <div className="flex items-center gap-2.5">
                <GeometricAvatar preset={selectedMaterial.seniorAvatarPreset} size="sm" />
                <div className="min-w-0">
                  <p className="text-xs font-mono font-medium text-white truncate">
                    {selectedMaterial.seniorHandle}
                  </p>
                  <p className="text-[11px] text-emerald-400/90 truncate">
                    Verified Senior · {selectedMaterial.seniorDepartment}
                  </p>
                </div>
              </div>

              <div className="pt-2.5 border-t border-white/[0.06] space-y-2 text-xs text-slate-300">
                <div className="flex items-start gap-2">
                  <MapPin className="w-3.5 h-3.5 text-indigo-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[11px] text-slate-500">Preferred Pickup Spot</p>
                    <p>{selectedMaterial.pickupSpot}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Clock className="w-3.5 h-3.5 text-indigo-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[11px] text-slate-500">Availability Window</p>
                    <p>{selectedMaterial.availabilityWindow}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="p-4 border-t border-white/[0.07] shrink-0">
            <button
              type="button"
              onClick={() => {
                onMessagePeer({
                  id: selectedMaterial.seniorId,
                  handle: selectedMaterial.seniorHandle,
                  avatarPreset: selectedMaterial.seniorAvatarPreset,
                  role: 'senior',
                  department: selectedMaterial.seniorDepartment,
                  relatedMaterialId: selectedMaterial.id,
                  relatedMaterialTitle: selectedMaterial.title,
                });
                onCloseMobile?.();
              }}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-medium px-4 py-2.5 transition-colors"
            >
              <Lock className="w-4 h-4" />
              <span>Message Senior Privately</span>
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="h-16 px-5 border-b border-white/[0.07] flex items-center justify-between gap-2 shrink-0">
            <span className="font-display text-sm font-semibold text-white">
              Active Seniors &amp; Peers
            </span>
            {mobileOpen && onCloseMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close active peers panel"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] xl:hidden"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-6">
            {/* Verified Seniors */}
            <div>
              <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                <span className="font-medium">Verified Seniors</span>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {seniors.length}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mb-3">
                Tap any senior to open a private 1-on-1 DM.
              </p>
              <ul className="space-y-1.5">
                {seniors.map((peer) => (
                  <li key={peer.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onMessagePeer({
                          id: peer.id,
                          handle: peer.handle,
                          avatarPreset: peer.avatarPreset,
                          role: peer.role,
                          department: `${peer.department} · ${peer.yearLabel}`,
                        });
                        onCloseMobile?.();
                      }}
                      aria-label={`Start encrypted DM with senior ${peer.handle}`}
                      className="w-full p-2.5 rounded-xl bg-[#111827]/70 hover:bg-[#161F33] border border-white/[0.06] hover:border-indigo-400/30 text-left transition-colors group"
                    >
                      <div className="flex items-center gap-2.5">
                        <GeometricAvatar preset={peer.avatarPreset} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <p className="text-xs font-mono font-medium text-slate-100 truncate">
                              {peer.handle}
                            </p>
                            <MessageSquare className="w-3.5 h-3.5 text-slate-500 group-hover:text-indigo-300 shrink-0 transition-colors" />
                          </div>
                          <p className="text-[11px] text-emerald-400/85 truncate">
                            {peer.yearLabel} · {peer.department}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            {peer.specialty}
                          </p>
                        </div>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Online Peers */}
            <div>
              <div className="flex items-center justify-between text-xs text-slate-400 mb-2.5">
                <span className="font-medium">Online Peers</span>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {students.length}
                </span>
              </div>
              <ul className="space-y-1.5">
                {students.map((peer) => (
                  <li key={peer.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onMessagePeer({
                          id: peer.id,
                          handle: peer.handle,
                          avatarPreset: peer.avatarPreset,
                          role: peer.role,
                          department: `${peer.department} · ${peer.yearLabel}`,
                        });
                        onCloseMobile?.();
                      }}
                      aria-label={`Start encrypted DM with peer ${peer.handle}`}
                      className="w-full p-2 rounded-xl hover:bg-white/[0.04] border border-transparent hover:border-white/[0.08] text-left transition-colors flex items-center gap-2.5"
                    >
                      <GeometricAvatar preset={peer.avatarPreset} size="xs" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-mono text-slate-200 truncate">{peer.handle}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {peer.yearLabel} · {peer.specialty}
                        </p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* GuardBot Charter */}
            <div className="rounded-xl bg-[#111827] border border-white/[0.07] p-3.5 space-y-2">
              <p className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                GuardBot Community Rules
              </p>
              <ul className="text-[11px] text-slate-400 space-y-1.5 leading-relaxed">
                <li>1. Zero profanity, mocking, or personal attacks.</li>
                <li>2. Never post phone numbers in public channels.</li>
                <li>3. 3 blocked messages trigger a 2-day posting cooldown.</li>
              </ul>
            </div>
          </div>
        </>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Right Column */}
      <aside className="hidden xl:block w-[332px] shrink-0 h-screen sticky top-0">
        {panelBody}
      </aside>

      {/* Mobile / Tablet Drawer (also auto-opens on smaller screens when a material is selected) */}
      {(mobileOpen || (showMaterialDetails && selectedMaterial)) && (
        <div
          className={`fixed inset-0 z-40 xl:hidden flex justify-end ${
            mobileOpen || showMaterialDetails ? '' : 'hidden'
          }`}
        >
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => {
              onCloseMobile?.();
              if (showMaterialDetails) onClearMaterial?.();
            }}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[330px] max-w-[90vw] h-full shadow-2xl">
            {panelBody}
          </aside>
        </div>
      )}

      {/* Protected Zoom Lightbox for Material Photo */}
      {zoomedPhoto && selectedMaterial && (
        <div
          className="fixed inset-0 z-[90] bg-black/92 flex items-center justify-center p-4 sm:p-8 cv-protected-surface"
          role="dialog"
          aria-modal="true"
          aria-label={`Protected zoom view of ${selectedMaterial.title}`}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div className="relative max-w-4xl w-full rounded-2xl overflow-hidden border border-white/15 bg-[#0B0F19] shadow-2xl">
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-medium text-white truncate">{selectedMaterial.title}</p>
                <p className="text-xs text-slate-400 font-mono">
                  Watermark active · Right-click &amp; drag disabled
                </p>
              </div>
              <button
                type="button"
                onClick={() => setZoomedPhoto(false)}
                aria-label="Close photo zoom view"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="relative aspect-[4/3] max-h-[75vh] w-full overflow-hidden">
              <SafeMaterialImage
                src={selectedMaterial.imageUrl}
                alt={selectedMaterial.title}
                title={selectedMaterial.title}
              />
              <DynamicWatermark handle={user.handle} />
            </div>
          </div>
        </div>
      )}
    </>
  );
};
