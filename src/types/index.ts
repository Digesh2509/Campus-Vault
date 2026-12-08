export type WorkspaceView = 'chat' | 'materials' | 'vault3d';

export type AvatarPresetId =
  | 'prism'
  | 'orbit'
  | 'hex'
  | 'wave'
  | 'lattice'
  | 'monolith'
  | 'nova'
  | 'cipher';

export interface StrikeRecord {
  id: string;
  timestamp: string;
  attemptedText: string;
  category: ModerationCategory;
  reason: string;
  source: 'local' | 'gemini';
}

export interface UserProfile {
  id: string;
  handle: string;
  mobileHash: string;
  mobileLast4: string;
  avatarPreset: AvatarPresetId;
  customAvatarDataUrl?: string;
  role: 'student' | 'senior';
  yearLabel: string;
  department: string;
  joinedAt: string;
  strikes: number;
  maxStrikes: number;
  isBanned: boolean;
  bannedAt?: string;
  banExpiresAt?: string;
  strikeHistory: StrikeRecord[];
}

export interface Channel {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: 'campus' | 'academics' | 'mentorship';
  memberCount: number;
  pinnedNotice: string;
}

export interface PeerMember {
  id: string;
  handle: string;
  avatarPreset: AvatarPresetId;
  role: 'senior' | 'student';
  yearLabel: string;
  department: string;
  specialty: string;
  status: 'online' | 'studying' | 'away';
  verifiedSenior: boolean;
}

export interface DirectThread {
  id: string;
  peerId: string;
  peerHandle: string;
  peerAvatarPreset: AvatarPresetId;
  peerRole: 'senior' | 'student';
  peerDepartment: string;
  relatedMaterialId?: string;
  relatedMaterialTitle?: string;
  lastActivityAt: string;
}

export interface EncryptedPayload {
  ciphertext: string;
  iv: string;
  algorithm: 'AES-GCM-256';
  keyFingerprint: string;
}

export interface ChatMessage {
  id: string;
  threadId: string; // channel id or dm id
  senderId: string;
  senderHandle: string;
  senderAvatarPreset: AvatarPresetId;
  senderCustomAvatar?: string;
  senderRole: 'student' | 'senior' | 'bot';
  senderYearLabel?: string;
  content: string; // decrypted plaintext in memory / display
  encrypted?: EncryptedPayload;
  timestamp: string;
  replyTo?: {
    id: string;
    senderHandle: string;
    excerpt: string;
  };
  helpfulCount?: number;
  helpfulByMe?: boolean;
  isSystemWarning?: boolean;
  warningMeta?: {
    strikeNumber: number;
    maxStrikes: number;
    category: ModerationCategory;
    source: 'local' | 'gemini';
    banExpiresAt?: string;
  };
}

export type MaterialCondition = 'Like New' | 'Gently Used' | 'Annotated' | 'Lab Ready';

export interface MaterialListing {
  id: string;
  title: string;
  subject: string;
  semester: string;
  category: 'Notes' | 'Textbook' | 'Lab Kit' | 'Drafter & Tools';
  condition: MaterialCondition;
  description: string;
  imageUrl: string;
  priceLabel: string; // e.g., "Free to borrow", "Deposit only", "₹150", "Free hand-down"
  seniorId: string;
  seniorHandle: string;
  seniorAvatarPreset: AvatarPresetId;
  seniorDepartment: string;
  pickupSpot: string;
  availabilityWindow: string;
  postedAt: string;
}

export type ModerationCategory =
  | 'clean'
  | 'profanity'
  | 'harassment'
  | 'spam'
  | 'pii_leak'
  | 'hate_speech';

export interface ModerationDecision {
  allowed: boolean;
  category: ModerationCategory;
  severity: 'none' | 'low' | 'medium' | 'high';
  reason: string;
  source: 'local' | 'gemini';
  semanticChecked: boolean;
  warningNote?: string;
}
