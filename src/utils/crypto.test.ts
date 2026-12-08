import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decryptMessageText,
  encryptMessageText,
  generateVaultKeyBundle,
  importVaultKeyBundle,
} from './crypto';

test('Web Crypto ECDH + AES-GCM-256 encrypts and decrypts messages accurately', async () => {
  const bundle = await generateVaultKeyBundle();
  assert.equal(bundle.fingerprint.split(' ').length, 8);
  assert.equal(bundle.safetyNumber.split(' ').length, 6);

  const plaintext = 'Meet near Central Library Canteen at 4:30 PM for the DSA notebook.';
  const encrypted = await encryptMessageText(plaintext, bundle.aesKey, bundle.fingerprint);

  assert.equal(encrypted.algorithm, 'AES-GCM-256');
  assert.notEqual(encrypted.ciphertext, plaintext);
  assert.ok(encrypted.iv.length > 8);

  const decrypted = await decryptMessageText(encrypted, bundle.aesKey);
  assert.equal(decrypted, plaintext);
});

test('Persisted JWK bundle re-imports and decrypts previously encrypted payloads', async () => {
  const original = await generateVaultKeyBundle();
  const secretMsg = 'End-to-end encrypted anonymous note';
  const payload = await encryptMessageText(secretMsg, original.aesKey, original.fingerprint);

  const restored = await importVaultKeyBundle({
    rawAesJwk: original.rawAesJwk,
    ecdhPublicJwk: original.ecdhPublicJwk,
    fingerprint: original.fingerprint,
    safetyNumber: original.safetyNumber,
    createdAt: original.createdAt,
  });

  const recovered = await decryptMessageText(payload, restored.aesKey);
  assert.equal(recovered, secretMsg);
});
