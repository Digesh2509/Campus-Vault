/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { BanStatusScreen } from './components/BanStatusScreen';
import { ChatWorkspace } from './components/ChatWorkspace';
import { InteractiveWaveBackdrop } from './components/InteractiveWaveBackdrop';
import { KeyVerificationModal } from './components/KeyVerificationModal';
import { LeftSidebar } from './components/LeftSidebar';
import { MaterialsBoard } from './components/MaterialsBoard';
import { OnboardingScreen } from './components/OnboardingScreen';
import { PrivacyShieldGuard } from './components/PrivacyShield';
import { ProfileModal } from './components/ProfileModal';
import { QuickGuideModal } from './components/QuickGuideModal';
import { RightPanel } from './components/RightPanel';
import { Vault3DWorkspace } from './components/Vault3DWorkspace';
import { SEED_CHANNELS, SEED_PEERS } from './data/seedData';
import { moderateMessage } from './services/moderationService';
import { vaultStorage } from './services/storageService';
import type {
  ChatMessage,
  DirectThread,
  MaterialListing,
  PeerMember,
  UserProfile,
  WorkspaceView,
} from './types/index';
import {
  encryptMessageText,
  generateVaultKeyBundle,
  importVaultKeyBundle,
  type VaultKeyBundle,
} from './utils/crypto';
import {
  applyStrikeTransition,
  formatBanCountdown,
  getBanRemainingMs,
  hashMobileForPrivacy,
  isBanActive,
  reconcileUserBanState,
} from './utils/moderation';

function createDemoAutostartProfile(): UserProfile {
  return {
    id: `user_${hashMobileForPrivacy('9876543210')}`,
    handle: 'QuietScholar_402',
    mobileHash: hashMobileForPrivacy('9876543210'),
    mobileLast4: '3210',
    avatarPreset: 'prism',
    role: 'student',
    yearLabel: '2nd Year',
    department: 'Computer Science',
    joinedAt: new Date().toISOString(),
    strikes: 0,
    maxStrikes: 3,
    isBanned: false,
    strikeHistory: [],
  };
}

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(() => {
    const saved = vaultStorage.loadActiveProfile();
    if (saved) {
      const reconciled = reconcileUserBanState(saved);
      if (reconciled !== saved) {
        vaultStorage.saveProfile(reconciled);
      }
      return reconciled;
    }
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        const demo = createDemoAutostartProfile();
        vaultStorage.saveProfile(demo);
        return demo;
      }
    }
    return null;
  });

  const [activeView, setActiveView] = useState<WorkspaceView>('chat');
  const [activeThreadId, setActiveThreadId] = useState<string>(SEED_CHANNELS[0].id);
  const [channelMessages, setChannelMessages] = useState<Record<string, ChatMessage[]>>(() =>
    vaultStorage.loadChannelMessages()
  );
  const [dmThreads, setDmThreads] = useState<DirectThread[]>(() =>
    user ? vaultStorage.loadDmThreads(user.id) : []
  );
  const [dmMessages, setDmMessages] = useState<Record<string, ChatMessage[]>>(() =>
    user ? vaultStorage.loadDmMessages(user.id) : {}
  );
  const [materials, setMaterials] = useState<MaterialListing[]>(() => vaultStorage.loadMaterials());
  const [bookmarkIds, setBookmarkIds] = useState<string[]>(() =>
    user ? vaultStorage.loadBookmarks(user.id) : []
  );
  const [selectedMaterialId, setSelectedMaterialId] = useState<string | null>(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 1280) {
      return null;
    }
    return vaultStorage.loadMaterials()[0]?.id ?? null;
  });

  // E2EE Web Crypto Session Key Bundle (per account)
  const [keyBundle, setKeyBundle] = useState<VaultKeyBundle | null>(null);
  const [isModerating, setIsModerating] = useState(false);
  const [peerReplyingHandle, setPeerReplyingHandle] = useState<string | null>(null);
  const [moderationNotice, setModerationNotice] = useState<string | null>(null);
  const dmReplyTimerRef = useRef<number | null>(null);
  const loadedAccountIdRef = useRef<string | null>(user?.id ?? null);

  // Modals & Mobile Drawers
  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const [banModalOpen, setBanModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [guideModalOpen, setGuideModalOpen] = useState(false);
  const [forcedShield, setForcedShield] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobilePeersOpen, setMobilePeersOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2800);
  };

  // Initialize or restore Web Crypto AES-GCM / ECDH key bundle for the logged-in account
  useEffect(() => {
    if (!user?.id) {
      setKeyBundle(null);
      return;
    }
    const accountId = user.id;
    let cancelled = false;
    async function initKeys() {
      try {
        const saved = vaultStorage.loadKeyRecord(accountId);
        if (saved) {
          const restored = await importVaultKeyBundle(saved);
          if (!cancelled) setKeyBundle(restored);
          return;
        }
        const created = await generateVaultKeyBundle();
        vaultStorage.saveKeyRecord(accountId, {
          rawAesJwk: created.rawAesJwk,
          ecdhPublicJwk: created.ecdhPublicJwk,
          fingerprint: created.fingerprint,
          safetyNumber: created.safetyNumber,
          createdAt: created.createdAt,
        });
        if (!cancelled) setKeyBundle(created);
      } catch (err) {
        console.error('Failed to initialize Web Crypto E2EE key bundle:', err);
      }
    }
    initKeys();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  useEffect(() => {
    return () => {
      if (dmReplyTimerRef.current) window.clearTimeout(dmReplyTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Track live clock while user is suspended so messaging unlocks automatically after 2 days
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!user?.isBanned) return;
    const checkExpiry = () => {
      const current = Date.now();
      setNowMs(current);
      setUser((prev) => (prev ? reconcileUserBanState(prev, current) : prev));
    };
    checkExpiry();
    const interval = window.setInterval(checkExpiry, 30_000);
    return () => window.clearInterval(interval);
  }, [user?.isBanned, user?.banExpiresAt, user?.bannedAt]);

  const banRemainingLabel = useMemo(() => {
    if (!user || !isBanActive(user, nowMs)) return null;
    return formatBanCountdown(getBanRemainingMs(user, nowMs));
  }, [user, nowMs]);

  // Persist domain state changes (scoped strictly to the currently loaded account)
  useEffect(() => {
    if (user) vaultStorage.saveProfile(user);
  }, [user]);

  useEffect(() => {
    vaultStorage.saveChannelMessages(channelMessages);
  }, [channelMessages]);

  useEffect(() => {
    if (user && loadedAccountIdRef.current === user.id) {
      vaultStorage.saveDmThreads(user.id, dmThreads);
    }
  }, [user, dmThreads]);

  useEffect(() => {
    if (user && loadedAccountIdRef.current === user.id) {
      vaultStorage.saveDmMessages(user.id, dmMessages);
    }
  }, [user, dmMessages]);

  useEffect(() => {
    vaultStorage.saveMaterials(materials);
  }, [materials]);

  useEffect(() => {
    if (user && loadedAccountIdRef.current === user.id) {
      vaultStorage.saveBookmarks(user.id, bookmarkIds);
    }
  }, [user, bookmarkIds]);

  const activeChannel = useMemo(
    () => SEED_CHANNELS.find((c) => c.id === activeThreadId),
    [activeThreadId]
  );

  const activeDm = useMemo(
    () => dmThreads.find((d) => d.id === activeThreadId),
    [dmThreads, activeThreadId]
  );

  const selectedMaterial = useMemo(
    () => materials.find((m) => m.id === selectedMaterialId) ?? null,
    [materials, selectedMaterialId]
  );

  const activeMessages = activeThreadId.startsWith('dm_')
    ? dmMessages[activeThreadId] || []
    : channelMessages[activeThreadId] || [];

  const latestEncryptedMessage = useMemo(() => {
    for (let i = activeMessages.length - 1; i >= 0; i--) {
      if (activeMessages[i].encrypted) return activeMessages[i];
    }
    return undefined;
  }, [activeMessages]);

  const appendThreadMessage = (threadId: string, message: ChatMessage) => {
    if (threadId.startsWith('dm_')) {
      setDmMessages((prev) => ({
        ...prev,
        [threadId]: [...(prev[threadId] || []), message],
      }));
    } else {
      setChannelMessages((prev) => ({
        ...prev,
        [threadId]: [...(prev[threadId] || []), message],
      }));
    }
  };

  const handleCompleteOnboarding = (
    profile: UserProfile,
    meta?: { isNewAccount?: boolean; usernameReset?: boolean }
  ) => {
    const reconciled = reconcileUserBanState(profile);
    vaultStorage.saveProfile(reconciled);
    loadedAccountIdRef.current = reconciled.id;
    setDmThreads(vaultStorage.loadDmThreads(reconciled.id));
    setDmMessages(vaultStorage.loadDmMessages(reconciled.id));
    setBookmarkIds(vaultStorage.loadBookmarks(reconciled.id));
    setActiveThreadId(SEED_CHANNELS[0].id);
    setActiveView('chat');
    setModerationNotice(null);
    setPeerReplyingHandle(null);
    setUser(reconciled);
    showToast(
      meta?.usernameReset
        ? `Username updated to ${reconciled.handle}. Welcome back!`
        : meta?.isNewAccount
          ? `Account created! Welcome to CampusVault, ${reconciled.handle}.`
          : `Welcome back, ${reconciled.handle}.`
    );
  };

  const handleSignOut = () => {
    if (dmReplyTimerRef.current) window.clearTimeout(dmReplyTimerRef.current);
    vaultStorage.clearSession();
    loadedAccountIdRef.current = null;
    setUser(null);
    setDmThreads([]);
    setDmMessages({});
    setBookmarkIds([]);
    setActiveThreadId(SEED_CHANNELS[0].id);
    setActiveView('chat');
    setPeerReplyingHandle(null);
    setModerationNotice(null);
    setBanModalOpen(false);
    setKeyModalOpen(false);
    setProfileModalOpen(false);
  };

  const handleRotateKey = async () => {
    if (!user) return;
    try {
      const fresh = await generateVaultKeyBundle();
      vaultStorage.saveKeyRecord(user.id, {
        rawAesJwk: fresh.rawAesJwk,
        ecdhPublicJwk: fresh.ecdhPublicJwk,
        fingerprint: fresh.fingerprint,
        safetyNumber: fresh.safetyNumber,
        createdAt: fresh.createdAt,
      });
      setKeyBundle(fresh);
    } catch (err) {
      console.error('Failed to rotate Web Crypto session key:', err);
      showToast('Could not rotate encryption key right now.');
    }
  };

  const handleToggleHelpful = (messageId: string) => {
    const updater = (prev: Record<string, ChatMessage[]>) => {
      const list = prev[activeThreadId] || [];
      return {
        ...prev,
        [activeThreadId]: list.map((msg) => {
          if (msg.id !== messageId) return msg;
          const nextByMe = !msg.helpfulByMe;
          const baseCount = msg.helpfulCount ?? 0;
          return {
            ...msg,
            helpfulByMe: nextByMe,
            helpfulCount: nextByMe ? baseCount + 1 : Math.max(0, baseCount - 1),
          };
        }),
      };
    };
    if (activeThreadId.startsWith('dm_')) {
      setDmMessages(updater);
    } else {
      setChannelMessages(updater);
    }
  };

  const handleToggleBookmark = (materialId: string) => {
    setBookmarkIds((prev) => {
      const exists = prev.includes(materialId);
      showToast(exists ? 'Removed from saved materials.' : 'Saved to your bookmarks.');
      return exists ? prev.filter((id) => id !== materialId) : [materialId, ...prev];
    });
  };

  const handleSendMessage = async (
    content: string,
    replyTo?: ChatMessage['replyTo']
  ) => {
    if (!user) return;
    const currentUser = reconcileUserBanState(user);
    if (currentUser !== user) {
      setUser(currentUser);
    }
    if (currentUser.isBanned) return;
    setIsModerating(true);
    setModerationNotice(null);

    const targetThreadId = activeThreadId;
    const targetDm = activeDm;
    const roomLabel = targetDm ? `DM:${targetDm.peerHandle}` : activeChannel?.name || '#general-help';

    try {
      const decision = await moderateMessage(content, roomLabel);
      const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      if (!decision.allowed) {
        const nowIso = new Date().toISOString();
        const transition = applyStrikeTransition(
          currentUser.strikes,
          currentUser.maxStrikes,
          content,
          decision.category,
          decision.reason,
          decision.source,
          nowIso
        );

        const updatedUser: UserProfile = {
          ...currentUser,
          strikes: transition.nextStrikes,
          isBanned: transition.isNowBanned,
          bannedAt: transition.isNowBanned ? nowIso : currentUser.bannedAt,
          banExpiresAt: transition.isNowBanned ? transition.banExpiresAt : currentUser.banExpiresAt,
          strikeHistory: [...currentUser.strikeHistory, transition.strikeRecord],
        };
        setUser(updatedUser);

        const warningMessage: ChatMessage = {
          id: `warn_${Date.now()}`,
          threadId: targetThreadId,
          senderId: 'guardbot',
          senderHandle: 'GuardBot',
          senderAvatarPreset: 'cipher',
          senderRole: 'bot',
          content: `${transition.warningHeadline} — ${transition.warningDetail}`,
          timestamp: nowTime,
          isSystemWarning: true,
          warningMeta: {
            strikeNumber: transition.nextStrikes,
            maxStrikes: currentUser.maxStrikes,
            category: decision.category,
            source: decision.source,
            banExpiresAt: transition.banExpiresAt,
          },
        };

        appendThreadMessage(targetThreadId, warningMessage);

        if (transition.isNowBanned) {
          setBanModalOpen(true);
        }
        return;
      }

      if (decision.warningNote) {
        setModerationNotice(decision.warningNote);
      }

      // Encrypt message client-side via Web Crypto API AES-256-GCM
      let encryptedPayload = undefined;
      if (keyBundle) {
        try {
          encryptedPayload = await encryptMessageText(
            content,
            keyBundle.aesKey,
            keyBundle.fingerprint
          );
        } catch (err) {
          console.error('Message encryption fallback:', err);
        }
      }

      const outgoing: ChatMessage = {
        id: `msg_${Date.now()}`,
        threadId: targetThreadId,
        senderId: currentUser.id,
        senderHandle: currentUser.handle,
        senderAvatarPreset: currentUser.avatarPreset,
        senderCustomAvatar: currentUser.customAvatarDataUrl,
        senderRole: currentUser.role,
        senderYearLabel: `${currentUser.yearLabel} · ${currentUser.department}`,
        content,
        encrypted: encryptedPayload,
        replyTo,
        timestamp: nowTime,
      };

      appendThreadMessage(targetThreadId, outgoing);

      // Live encrypted reply simulation when messaging a senior/peer in a 1-on-1 DM
      if (targetDm && targetDm.peerId !== currentUser.id) {
        const senderAccountId = currentUser.id;
        setPeerReplyingHandle(targetDm.peerHandle);
        const relatedMat = materials.find((m) => m.id === targetDm.relatedMaterialId);
        const replyText = relatedMat
          ? `Got your message! I can bring "${relatedMat.title}" to ${relatedMat.pickupSpot} during ${relatedMat.availabilityWindow}. Just drop your preferred 10-minute window here — quick quiet handover.`
          : `Thanks for reaching out privately! Let me know which subject or lab you need help with and I will share what worked for me.`;

        dmReplyTimerRef.current = window.setTimeout(async () => {
          if (loadedAccountIdRef.current !== senderAccountId) return;
          let replyEncrypted = undefined;
          if (keyBundle) {
            try {
              replyEncrypted = await encryptMessageText(
                replyText,
                keyBundle.aesKey,
                keyBundle.fingerprint
              );
            } catch {
              replyEncrypted = undefined;
            }
          }
          const replyTime = new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          });
          const incoming: ChatMessage = {
            id: `msg_reply_${Date.now()}`,
            threadId: targetThreadId,
            senderId: targetDm.peerId,
            senderHandle: targetDm.peerHandle,
            senderAvatarPreset: targetDm.peerAvatarPreset,
            senderRole: targetDm.peerRole,
            senderYearLabel: targetDm.peerDepartment,
            content: replyText,
            encrypted: replyEncrypted,
            timestamp: replyTime,
          };
          appendThreadMessage(targetThreadId, incoming);
          setPeerReplyingHandle(null);
        }, 1100);
      }
    } finally {
      setIsModerating(false);
    }
  };

  const handleResetDemoStrikes = () => {
    if (!user) return;
    setUser({
      ...user,
      strikes: 0,
      isBanned: false,
      bannedAt: undefined,
      banExpiresAt: undefined,
      strikeHistory: [],
    });
    setBanModalOpen(false);
  };

  const handleOpenEncryptedDm = (peer: {
    id: string;
    handle: string;
    avatarPreset: PeerMember['avatarPreset'];
    role: 'senior' | 'student';
    department: string;
    relatedMaterialId?: string;
    relatedMaterialTitle?: string;
  }) => {
    const dmId = `dm_${peer.id}`;
    const existing = dmThreads.find((d) => d.id === dmId);
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    if (!existing) {
      const createdThread: DirectThread = {
        id: dmId,
        peerId: peer.id,
        peerHandle: peer.handle,
        peerAvatarPreset: peer.avatarPreset,
        peerRole: peer.role,
        peerDepartment: peer.department,
        relatedMaterialId: peer.relatedMaterialId,
        relatedMaterialTitle: peer.relatedMaterialTitle,
        lastActivityAt: nowTime,
      };
      setDmThreads((prev) => [createdThread, ...prev]);

      if (!dmMessages[dmId]) {
        const opener: ChatMessage = {
          id: `msg_dm_open_${Date.now()}`,
          threadId: dmId,
          senderId: 'guardbot',
          senderHandle: 'GuardBot',
          senderAvatarPreset: 'cipher',
          senderRole: 'bot',
          content: peer.relatedMaterialTitle
            ? `Encrypted 1-on-1 handover thread opened with ${peer.handle} regarding "${peer.relatedMaterialTitle}". Coordinate campus pickup safely here without sharing personal phone numbers.`
            : `Encrypted 1-on-1 DM established with ${peer.handle}. All messages use client-side AES-256-GCM encryption.`,
          timestamp: nowTime,
        };
        setDmMessages((prev) => ({
          ...prev,
          [dmId]: [opener],
        }));
      }
    } else if (peer.relatedMaterialId && peer.relatedMaterialId !== existing.relatedMaterialId) {
      setDmThreads((prev) =>
        prev.map((d) =>
          d.id === dmId
            ? {
                ...d,
                relatedMaterialId: peer.relatedMaterialId,
                relatedMaterialTitle: peer.relatedMaterialTitle,
                lastActivityAt: nowTime,
              }
            : d
        )
      );
    }

    setActiveThreadId(dmId);
    setActiveView('chat');
    setMobileNavOpen(false);
  };

  const handleRemoveDm = (dmId: string) => {
    const target = dmThreads.find((d) => d.id === dmId);
    setDmThreads((prev) => prev.filter((d) => d.id !== dmId));
    setDmMessages((prev) => {
      const next = { ...prev };
      delete next[dmId];
      return next;
    });
    if (activeThreadId === dmId) {
      setActiveThreadId(SEED_CHANNELS[0].id);
    }
    if (target) {
      showToast(`Closed private DM with ${target.peerHandle}.`);
    }
  };

  const handleStartQuickSeniorDm = () => {
    const firstSenior = SEED_PEERS.find((p) => p.role === 'senior');
    if (!firstSenior) return;
    handleOpenEncryptedDm({
      id: firstSenior.id,
      handle: firstSenior.handle,
      avatarPreset: firstSenior.avatarPreset,
      role: firstSenior.role,
      department: `${firstSenior.department} · ${firstSenior.yearLabel}`,
    });
  };

  const handleCreateMaterial = (listing: MaterialListing) => {
    setMaterials((prev) => [listing, ...prev]);
  };

  const waveTheme = !user ? 'onboarding' : activeView === 'materials' ? 'materials' : 'chat';
  const pauseBackgroundWaves = Boolean(user && activeView === 'vault3d');

  return (
    <div className="relative min-h-screen bg-[#0B0F19] text-slate-100">
      <InteractiveWaveBackdrop theme={waveTheme} paused={pauseBackgroundWaves} />

      {!user ? (
        <OnboardingScreen onComplete={handleCompleteOnboarding} />
      ) : (
        <PrivacyShieldGuard
          enabled={true}
          forcedActive={forcedShield}
          viewerHandle={user.handle}
          onDismissForced={() => setForcedShield(false)}
        >
          <div className="relative z-10 flex min-h-screen bg-transparent text-slate-100 overflow-x-hidden">
        {/* Column 1: Campus Channels & Direct DMs */}
        <LeftSidebar
          user={user}
          banRemainingLabel={banRemainingLabel}
          channels={SEED_CHANNELS}
          dmThreads={dmThreads}
          activeView={activeView}
          activeThreadId={activeThreadId}
          materialCount={materials.length}
          onSelectChannel={(channelId) => {
            setActiveThreadId(channelId);
            setActiveView('chat');
            setMobileNavOpen(false);
          }}
          onSelectDm={(dmId) => {
            setActiveThreadId(dmId);
            setActiveView('chat');
            setMobileNavOpen(false);
          }}
          onRemoveDm={handleRemoveDm}
          onSelectMaterialsView={() => {
            setActiveView('materials');
            setMobileNavOpen(false);
          }}
          onSelectVault3DView={() => {
            setActiveView('vault3d');
            setMobileNavOpen(false);
          }}
          onOpenBanStatus={() => setBanModalOpen(true)}
          onOpenProfile={() => setProfileModalOpen(true)}
          onSignOut={handleSignOut}
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
        />

        {/* Column 2: Encrypted Live Chat, Study Materials Board, or 3D Spatial Hub */}
        {activeView === 'chat' ? (
          <ChatWorkspace
            user={user}
            banRemainingLabel={banRemainingLabel}
            activeChannel={activeChannel}
            activeDm={activeDm}
            messages={activeMessages}
            keyFingerprint={keyBundle?.fingerprint || 'Initializing…'}
            isModerating={isModerating}
            peerReplyingHandle={peerReplyingHandle}
            moderationNotice={moderationNotice}
            onDismissNotice={() => setModerationNotice(null)}
            onSendMessage={handleSendMessage}
            onToggleHelpful={handleToggleHelpful}
            onOpenKeyModal={() => setKeyModalOpen(true)}
            onOpenBanStatus={() => setBanModalOpen(true)}
            onOpenQuickGuide={() => setGuideModalOpen(true)}
            onJumpToMaterials={() => setActiveView('materials')}
            onJumpToVault3D={() => setActiveView('vault3d')}
            onStartQuickSeniorDm={handleStartQuickSeniorDm}
            onTriggerShieldPreview={() => setForcedShield(true)}
            onOpenMobileNav={() => setMobileNavOpen(true)}
            onOpenMobilePeers={() => setMobilePeersOpen(true)}
          />
        ) : activeView === 'vault3d' ? (
          <Vault3DWorkspace
            user={user}
            channels={SEED_CHANNELS}
            materials={materials}
            onOpenChannel={(channelId) => {
              setActiveThreadId(channelId);
              setActiveView('chat');
            }}
            onOpenMaterial={(mat) => {
              setSelectedMaterialId(mat.id);
              setActiveView('materials');
            }}
            onOpenMobileNav={() => setMobileNavOpen(true)}
            onOpenMobilePeers={() => setMobilePeersOpen(true)}
          />
        ) : (
          <MaterialsBoard
            user={user}
            materials={materials}
            bookmarkIds={bookmarkIds}
            selectedMaterialId={selectedMaterialId}
            onSelectMaterial={(mat) => setSelectedMaterialId(mat.id)}
            onToggleBookmark={handleToggleBookmark}
            onCreateMaterial={handleCreateMaterial}
            onOpenMobileNav={() => setMobileNavOpen(true)}
          />
        )}

        {/* Column 3: Active Seniors / Online Peers or Material Details Drawer */}
        <RightPanel
          user={user}
          activeView={activeView}
          peers={SEED_PEERS}
          selectedMaterial={selectedMaterial}
          isSelectedBookmarked={selectedMaterial ? bookmarkIds.includes(selectedMaterial.id) : false}
          onToggleBookmark={handleToggleBookmark}
          onMessagePeer={handleOpenEncryptedDm}
          onClearMaterial={() => setSelectedMaterialId(null)}
          mobileOpen={mobilePeersOpen}
          onCloseMobile={() => setMobilePeersOpen(false)}
        />
      </div>

      {/* E2EE Key Fingerprint Verification Modal */}
      <KeyVerificationModal
        open={keyModalOpen}
        fingerprint={keyBundle?.fingerprint || 'Generating key…'}
        safetyNumber={keyBundle?.safetyNumber || '00000 00000 00000 00000 00000 00000'}
        createdAt={keyBundle?.createdAt || new Date().toISOString()}
        latestEncryptedMessage={latestEncryptedMessage}
        onRotateKey={handleRotateKey}
        onClose={() => setKeyModalOpen(false)}
      />

      {/* GuardBot Ban Status & Strike Log Modal */}
      <BanStatusScreen
        open={banModalOpen}
        user={user}
        banRemainingLabel={banRemainingLabel}
        onResetDemoStrikes={handleResetDemoStrikes}
        onClose={() => setBanModalOpen(false)}
      />

      {/* Edit Anonymous Campus Identity Modal */}
      <ProfileModal
        open={profileModalOpen}
        user={user}
        onSave={(updated) => {
          setUser(updated);
          showToast(`Profile updated (@${updated.handle}).`);
        }}
        onClose={() => setProfileModalOpen(false)}
      />

      {/* Interactive Beginner Guide Modal */}
      <QuickGuideModal
        open={guideModalOpen}
        onClose={() => setGuideModalOpen(false)}
        onJumpToChat={() => {
          setActiveView('chat');
          setActiveThreadId(SEED_CHANNELS[0].id);
        }}
        onJumpToMaterials={() => setActiveView('materials')}
        onMessageFirstSenior={handleStartQuickSeniorDm}
        onPreviewShield={() => setForcedShield(true)}
      />

      {/* Crisp Live Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] rounded-xl bg-[#111827]/95 border border-indigo-400/35 px-4 py-2.5 text-xs font-medium text-slate-100 shadow-2xl"
        >
          {toastMessage}
        </div>
      )}
        </PrivacyShieldGuard>
      )}
    </div>
  );
}
