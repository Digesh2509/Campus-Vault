import type {
  ChatMessage,
  DirectThread,
  MaterialListing,
  UserProfile,
} from '../types/index';
import {
  SEED_MATERIALS,
  SEED_MESSAGES,
} from '../data/seedData';

/**
 * Clean repository abstraction so CampusVault can run immediately on localStorage + IndexedDB
 * and later swap in Firebase Firestore or Supabase without touching UI components.
 *
 * Accounts, Encrypted DMs, DM messages, and Bookmarks are strictly isolated per userId (derived from mobile number),
 * while public Campus Channels and Study Materials are shared campus-wide.
 */
export interface VaultKeyRecord {
  rawAesJwk: JsonWebKey;
  ecdhPublicJwk: JsonWebKey;
  fingerprint: string;
  safetyNumber: string;
  createdAt: string;
}

export interface VaultRepository {
  loadActiveProfile(): UserProfile | null;
  loadAllAccounts(): Record<string, UserProfile>;
  loadAccountByMobileHash(mobileHash: string): UserProfile | null;
  saveProfile(profile: UserProfile | null): void;

  loadChannelMessages(): Record<string, ChatMessage[]>;
  saveChannelMessages(messages: Record<string, ChatMessage[]>): void;

  loadDmThreads(userId: string): DirectThread[];
  saveDmThreads(userId: string, threads: DirectThread[]): void;
  loadDmMessages(userId: string): Record<string, ChatMessage[]>;
  saveDmMessages(userId: string, messages: Record<string, ChatMessage[]>): void;

  loadMaterials(): MaterialListing[];
  saveMaterials(materials: MaterialListing[]): void;

  loadKeyRecord(userId: string): VaultKeyRecord | null;
  saveKeyRecord(userId: string, record: VaultKeyRecord): void;

  loadBookmarks(userId: string): string[];
  saveBookmarks(userId: string, ids: string[]): void;

  clearSession(): void;
}

const STORAGE_KEYS = {
  activeUserId: 'campusvault:v2:active_user_id',
  accounts: 'campusvault:v2:accounts',
  channelMessages: 'campusvault:v2:channel_messages',
  materials: 'campusvault:v1:materials',
  legacyProfile: 'campusvault:v1:profile',
  userDms: (userId: string) => `campusvault:v2:dms:${userId}`,
  userDmMessages: (userId: string) => `campusvault:v2:dm_messages:${userId}`,
  userE2eeKey: (userId: string) => `campusvault:v2:e2ee_key:${userId}`,
  userBookmarks: (userId: string) => `campusvault:v2:bookmarks:${userId}`,
};

const IDB_NAME = 'CampusVaultLocalDB';
const IDB_STORE = 'vault_kv';

function mirrorToIndexedDB(key: string, value: unknown): void {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return;
  try {
    const request = window.indexedDB.open(IDB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(value, key);
    };
  } catch {
    // IndexedDB unavailable in restricted environments; localStorage remains primary
  }
}

function safeJsonParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getSeedChannelMessages(): Record<string, ChatMessage[]> {
  const result: Record<string, ChatMessage[]> = {};
  for (const [threadId, msgs] of Object.entries(SEED_MESSAGES)) {
    if (threadId.startsWith('ch_')) {
      result[threadId] = msgs;
    }
  }
  return result;
}

export const vaultStorage: VaultRepository = {
  loadAllAccounts() {
    if (typeof window === 'undefined') return {};
    return safeJsonParse<Record<string, UserProfile>>(
      window.localStorage.getItem(STORAGE_KEYS.accounts),
      {}
    );
  },

  loadAccountByMobileHash(mobileHash: string) {
    const accounts = this.loadAllAccounts();
    return accounts[`user_${mobileHash}`] || null;
  },

  loadActiveProfile() {
    if (typeof window === 'undefined') return null;
    const activeId = window.localStorage.getItem(STORAGE_KEYS.activeUserId);
    if (activeId) {
      const accounts = this.loadAllAccounts();
      if (accounts[activeId]) return accounts[activeId];
    }

    // One-time migration from v1 single profile key
    const legacy = safeJsonParse<UserProfile | null>(
      window.localStorage.getItem(STORAGE_KEYS.legacyProfile),
      null
    );
    if (legacy) {
      this.saveProfile(legacy);
      window.localStorage.removeItem(STORAGE_KEYS.legacyProfile);
      return legacy;
    }

    return null;
  },

  saveProfile(profile) {
    if (typeof window === 'undefined') return;
    if (!profile) {
      window.localStorage.removeItem(STORAGE_KEYS.activeUserId);
      return;
    }
    const accounts = this.loadAllAccounts();
    accounts[profile.id] = profile;
    window.localStorage.setItem(STORAGE_KEYS.accounts, JSON.stringify(accounts));
    window.localStorage.setItem(STORAGE_KEYS.activeUserId, profile.id);
    mirrorToIndexedDB(STORAGE_KEYS.accounts, accounts);
    mirrorToIndexedDB(STORAGE_KEYS.activeUserId, profile.id);
  },

  loadChannelMessages() {
    const seed = getSeedChannelMessages();
    if (typeof window === 'undefined') return seed;
    const saved = safeJsonParse<Record<string, ChatMessage[]> | null>(
      window.localStorage.getItem(STORAGE_KEYS.channelMessages),
      null
    );
    if (!saved) return seed;
    return { ...seed, ...saved };
  },

  saveChannelMessages(messages) {
    if (typeof window === 'undefined') return;
    const onlyChannels: Record<string, ChatMessage[]> = {};
    for (const [key, list] of Object.entries(messages)) {
      if (key.startsWith('ch_')) {
        onlyChannels[key] = list;
      }
    }
    window.localStorage.setItem(STORAGE_KEYS.channelMessages, JSON.stringify(onlyChannels));
    mirrorToIndexedDB(STORAGE_KEYS.channelMessages, onlyChannels);
  },

  loadDmThreads(userId) {
    if (typeof window === 'undefined' || !userId) return [];
    const saved = safeJsonParse<DirectThread[] | null>(
      window.localStorage.getItem(STORAGE_KEYS.userDms(userId)),
      null
    );
    return Array.isArray(saved) ? saved : [];
  },

  saveDmThreads(userId, threads) {
    if (typeof window === 'undefined' || !userId) return;
    const key = STORAGE_KEYS.userDms(userId);
    window.localStorage.setItem(key, JSON.stringify(threads));
    mirrorToIndexedDB(key, threads);
  },

  loadDmMessages(userId) {
    if (typeof window === 'undefined' || !userId) return {};
    const saved = safeJsonParse<Record<string, ChatMessage[]> | null>(
      window.localStorage.getItem(STORAGE_KEYS.userDmMessages(userId)),
      null
    );
    return saved && typeof saved === 'object' ? saved : {};
  },

  saveDmMessages(userId, messages) {
    if (typeof window === 'undefined' || !userId) return;
    const key = STORAGE_KEYS.userDmMessages(userId);
    window.localStorage.setItem(key, JSON.stringify(messages));
    mirrorToIndexedDB(key, messages);
  },

  loadMaterials() {
    if (typeof window === 'undefined') return SEED_MATERIALS;
    const saved = safeJsonParse<MaterialListing[] | null>(
      window.localStorage.getItem(STORAGE_KEYS.materials),
      null
    );
    return saved && saved.length > 0 ? saved : SEED_MATERIALS;
  },

  saveMaterials(materials) {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(STORAGE_KEYS.materials, JSON.stringify(materials));
    mirrorToIndexedDB(STORAGE_KEYS.materials, materials);
  },

  loadKeyRecord(userId) {
    if (typeof window === 'undefined' || !userId) return null;
    return safeJsonParse<VaultKeyRecord | null>(
      window.localStorage.getItem(STORAGE_KEYS.userE2eeKey(userId)),
      null
    );
  },

  saveKeyRecord(userId, record) {
    if (typeof window === 'undefined' || !userId) return;
    const key = STORAGE_KEYS.userE2eeKey(userId);
    window.localStorage.setItem(key, JSON.stringify(record));
    mirrorToIndexedDB(key, record);
  },

  loadBookmarks(userId) {
    if (typeof window === 'undefined' || !userId) return [];
    return safeJsonParse<string[]>(
      window.localStorage.getItem(STORAGE_KEYS.userBookmarks(userId)),
      []
    );
  },

  saveBookmarks(userId, ids) {
    if (typeof window === 'undefined' || !userId) return;
    const key = STORAGE_KEYS.userBookmarks(userId);
    window.localStorage.setItem(key, JSON.stringify(ids));
    mirrorToIndexedDB(key, ids);
  },

  clearSession() {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(STORAGE_KEYS.activeUserId);
    window.localStorage.removeItem(STORAGE_KEYS.legacyProfile);
  },
};
