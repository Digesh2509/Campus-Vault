import type { EncryptedPayload } from '../types/index';

export interface VaultKeyBundle {
  aesKey: CryptoKey;
  rawAesJwk: JsonWebKey;
  ecdhPublicJwk: JsonWebKey;
  fingerprint: string;
  safetyNumber: string;
  createdAt: string;
}

function getSubtleCrypto(): SubtleCrypto {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    return globalThis.crypto.subtle;
  }
  throw new Error('Web Crypto API is unavailable in this environment.');
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'));
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function computeKeyFingerprint(rawBytes: ArrayBuffer): Promise<{
  fingerprint: string;
  safetyNumber: string;
}> {
  const subtle = getSubtleCrypto();
  const digest = await subtle.digest('SHA-256', rawBytes);
  const bytes = new Uint8Array(digest);

  // 8 blocks of 4 uppercase hex chars (e.g., "4F8A 9C21 ...")
  const hexBlocks: string[] = [];
  for (let i = 0; i < 16; i += 2) {
    const pair =
      bytes[i].toString(16).padStart(2, '0') +
      bytes[i + 1].toString(16).padStart(2, '0');
    hexBlocks.push(pair.toUpperCase());
  }

  // 6 groups of 5 decimal digits for human safety-number verification
  const decimalGroups: string[] = [];
  for (let i = 0; i < 18; i += 3) {
    const val = ((bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2]) % 100000;
    decimalGroups.push(val.toString().padStart(5, '0'));
  }

  return {
    fingerprint: hexBlocks.join(' '),
    safetyNumber: decimalGroups.join(' '),
  };
}

export async function generateVaultKeyBundle(): Promise<VaultKeyBundle> {
  const subtle = getSubtleCrypto();

  // Generate an ECDH P-256 key pair (identity / peer exchange layer)
  const ecdhPair = await subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveKey', 'deriveBits']
  );

  // Derive an AES-GCM 256-bit room session key via ephemeral peer ECDH agreement
  const ephemeralPeer = await subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveKey', 'deriveBits']
  );

  const aesKey = await subtle.deriveKey(
    { name: 'ECDH', public: ephemeralPeer.publicKey },
    ecdhPair.privateKey,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );

  const rawAes = await subtle.exportKey('raw', aesKey);
  const rawAesJwk = await subtle.exportKey('jwk', aesKey);
  const ecdhPublicJwk = await subtle.exportKey('jwk', ecdhPair.publicKey);
  const { fingerprint, safetyNumber } = await computeKeyFingerprint(rawAes);

  return {
    aesKey,
    rawAesJwk,
    ecdhPublicJwk,
    fingerprint,
    safetyNumber,
    createdAt: new Date().toISOString(),
  };
}

export async function importVaultKeyBundle(serialized: {
  rawAesJwk: JsonWebKey;
  ecdhPublicJwk: JsonWebKey;
  fingerprint: string;
  safetyNumber: string;
  createdAt: string;
}): Promise<VaultKeyBundle> {
  const subtle = getSubtleCrypto();
  const aesKey = await subtle.importKey(
    'jwk',
    serialized.rawAesJwk,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );

  return {
    aesKey,
    rawAesJwk: serialized.rawAesJwk,
    ecdhPublicJwk: serialized.ecdhPublicJwk,
    fingerprint: serialized.fingerprint,
    safetyNumber: serialized.safetyNumber,
    createdAt: serialized.createdAt,
  };
}

export async function encryptMessageText(
  plaintext: string,
  key: CryptoKey,
  keyFingerprint: string
): Promise<EncryptedPayload> {
  const subtle = getSubtleCrypto();
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);

  const cipherBuffer = await subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoded
  );

  return {
    ciphertext: bytesToBase64(new Uint8Array(cipherBuffer)),
    iv: bytesToBase64(iv),
    algorithm: 'AES-GCM-256',
    keyFingerprint,
  };
}

export async function decryptMessageText(
  payload: Pick<EncryptedPayload, 'ciphertext' | 'iv'>,
  key: CryptoKey
): Promise<string> {
  const subtle = getSubtleCrypto();
  const iv = base64ToBytes(payload.iv);
  const cipherBytes = base64ToBytes(payload.ciphertext);

  const plainBuffer = await subtle.decrypt(
    { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
    key,
    cipherBytes.buffer as ArrayBuffer
  );

  return new TextDecoder().decode(plainBuffer);
}
