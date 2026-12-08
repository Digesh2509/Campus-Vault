import test from 'node:test';
import assert from 'node:assert/strict';
import type { UserProfile } from '../types/index';
import {
  authenticateExistingAccount,
  createNewAccount,
  isUsernameTaken,
  resetUsernameByMobile,
  suggestAvailableUsername,
} from './accounts';

test('createNewAccount creates distinct accounts and enforces case-insensitive username uniqueness without leaking phone numbers', () => {
  const registry: Record<string, UserProfile> = {};

  const first = createNewAccount(registry, {
    mobile: '9876543210',
    username: 'QuietScholar_101',
    yearLabel: '2nd Year',
    department: 'Computer Science',
    avatarPreset: 'prism',
    nowIso: '2026-12-07T10:00:00.000Z',
  });
  assert.equal(first.ok, true);
  if (!first.ok) return;
  registry[first.profile.id] = first.profile;

  // Another person checking if QuietScholar_101 is taken sees true (case-insensitive)
  assert.equal(isUsernameTaken('quietscholar_101', registry), true);
  assert.equal(isUsernameTaken('CobaltArchivist_408', registry), true); // reserved senior
  assert.equal(isUsernameTaken('FreshHandle_999', registry), false);

  // Another mobile number attempting the same username is rejected without exposing phone digits
  const duplicateUser = createNewAccount(registry, {
    mobile: '9123456789',
    username: 'quietscholar_101',
    yearLabel: '1st Year',
    department: 'Applied Physics',
    avatarPreset: 'orbit',
  });
  assert.equal(duplicateUser.ok, false);
  if (!duplicateUser.ok) {
    assert.equal(duplicateUser.field, 'username');
    assert.match(duplicateUser.error, /already taken/i);
    assert.doesNotMatch(duplicateUser.error, /9876|3210/);
  }

  // Same mobile number attempting a second account is prompted to Log In
  const duplicateMobile = createNewAccount(registry, {
    mobile: '9876543210',
    username: 'BrandNewName_222',
    yearLabel: '1st Year',
    department: 'Computer Science',
    avatarPreset: 'hex',
  });
  assert.equal(duplicateMobile.ok, false);
  if (!duplicateMobile.ok) {
    assert.equal(duplicateMobile.field, 'mobile');
    assert.match(duplicateMobile.error, /Log In/i);
  }

  // Suggest always returns an untaken handle
  const suggested = suggestAvailableUsername(registry);
  assert.equal(isUsernameTaken(suggested, registry), false);
});

test('authenticateExistingAccount requires matching username and mobile number and restores account state', () => {
  const registry: Record<string, UserProfile> = {};
  const created = createNewAccount(registry, {
    mobile: '9876543210',
    username: 'CalmCoder_404',
    yearLabel: '3rd Year',
    department: 'Electronics & ECE',
    avatarPreset: 'orbit',
    nowIso: '2026-12-07T10:00:00.000Z',
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;

  registry[created.profile.id] = { ...created.profile, strikes: 2 };

  // Wrong username with real mobile fails generically (does not disclose phone owner)
  const wrongName = authenticateExistingAccount(registry, {
    mobile: '9876543210',
    username: 'WrongPerson_999',
  });
  assert.equal(wrongName.ok, false);
  if (!wrongName.ok) {
    assert.doesNotMatch(wrongName.error, /CalmCoder_404|9876|3210/);
  }

  // Wrong mobile with real username fails generically
  const wrongMobile = authenticateExistingAccount(registry, {
    mobile: '9111111111',
    username: 'CalmCoder_404',
  });
  assert.equal(wrongMobile.ok, false);

  // Correct username (case-insensitive) + correct mobile restores full account
  const valid = authenticateExistingAccount(registry, {
    mobile: '9876543210',
    username: 'calmcoder_404',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.profile.handle, 'CalmCoder_404');
    assert.equal(valid.profile.strikes, 2);
    assert.equal(valid.profile.department, 'Electronics & ECE');
    assert.equal(valid.profile.role, 'senior');
  }
});

test('resetUsernameByMobile changes forgotten username via mobile while preserving account and enforcing uniqueness', () => {
  const registry: Record<string, UserProfile> = {};

  const acc1 = createNewAccount(registry, {
    mobile: '9876543210',
    username: 'ForgottenOne_111',
    yearLabel: '3rd Year',
    department: 'Applied Physics',
    avatarPreset: 'hex',
    nowIso: '2026-12-07T10:00:00.000Z',
  });
  const acc2 = createNewAccount(registry, {
    mobile: '9123456789',
    username: 'TakenPeer_222',
    yearLabel: '1st Year',
    department: 'Computer Science',
    avatarPreset: 'orbit',
    nowIso: '2026-12-07T10:05:00.000Z',
  });
  assert.equal(acc1.ok, true);
  assert.equal(acc2.ok, true);
  if (!acc1.ok || !acc2.ok) return;

  registry[acc1.profile.id] = { ...acc1.profile, strikes: 1 };
  registry[acc2.profile.id] = acc2.profile;

  // Unregistered mobile fails clearly
  const missing = resetUsernameByMobile(registry, {
    mobile: '9000000000',
    newUsername: 'FreshStart_777',
  });
  assert.equal(missing.ok, false);
  if (!missing.ok) {
    assert.equal(missing.field, 'mobile');
    assert.match(missing.error, /No account found/i);
  }

  // Attempting a username owned by another account fails without leaking phone digits
  const taken = resetUsernameByMobile(registry, {
    mobile: '9876543210',
    newUsername: 'takenpeer_222',
  });
  assert.equal(taken.ok, false);
  if (!taken.ok) {
    assert.equal(taken.field, 'username');
    assert.match(taken.error, /already taken/i);
    assert.doesNotMatch(taken.error, /9123|6789/);
  }

  // Valid reset updates handle and preserves all profile details
  const reset = resetUsernameByMobile(registry, {
    mobile: '9876543210',
    newUsername: 'FreshScholar_808',
  });
  assert.equal(reset.ok, true);
  if (!reset.ok) return;

  assert.equal(reset.previousHandle, 'ForgottenOne_111');
  assert.equal(reset.profile.id, acc1.profile.id);
  assert.equal(reset.profile.handle, 'FreshScholar_808');
  assert.equal(reset.profile.department, 'Applied Physics');
  assert.equal(reset.profile.yearLabel, '3rd Year');
  assert.equal(reset.profile.strikes, 1);

  // Persist updated profile and confirm old username is released & new username logs in
  registry[reset.profile.id] = reset.profile;
  assert.equal(isUsernameTaken('ForgottenOne_111', registry), false);
  assert.equal(isUsernameTaken('FreshScholar_808', registry), true);

  const oldLogin = authenticateExistingAccount(registry, {
    mobile: '9876543210',
    username: 'ForgottenOne_111',
  });
  assert.equal(oldLogin.ok, false);

  const newLogin = authenticateExistingAccount(registry, {
    mobile: '9876543210',
    username: 'FreshScholar_808',
  });
  assert.equal(newLogin.ok, true);
  if (newLogin.ok) {
    assert.equal(newLogin.profile.handle, 'FreshScholar_808');
  }
});
