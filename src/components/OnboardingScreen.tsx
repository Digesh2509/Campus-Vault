import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Lock,
  LogIn,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
  User,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { vaultStorage } from '../services/storageService';
import type { AvatarPresetId, UserProfile } from '../types/index';
import {
  authenticateExistingAccount,
  createNewAccount,
  isUsernameTaken,
  resetUsernameByMobile,
  suggestAvailableUsername,
} from '../utils/accounts';
import {
  hashMobileForPrivacy,
  isValidCampusHandle,
  isValidMobileNumber,
  normalizeMobileNumber,
} from '../utils/moderation';
import { AVATAR_PRESETS, GeometricAvatar } from './Avatars';
import { TiltCard3D } from './TiltCard3D';

interface OnboardingScreenProps {
  onComplete: (
    profile: UserProfile,
    meta?: { isNewAccount?: boolean; usernameReset?: boolean }
  ) => void;
}

type AuthMode = 'create' | 'login' | 'recover';
type AuthStep = 'form' | 'otp';

const COUNTRY_CODES = [
  { code: '+91', label: 'IN +91' },
  { code: '+1', label: 'US +1' },
  { code: '+44', label: 'UK +44' },
  { code: '+61', label: 'AU +61' },
  { code: '+65', label: 'SG +65' },
];

const YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year'];

const DEPARTMENTS = [
  'Computer Science',
  'Electronics & ECE',
  'Mechanical Eng.',
  'Applied Physics',
  'Mathematics & Computing',
  'Biotechnology',
];

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({ onComplete }) => {
  const existingAccounts = useMemo(() => vaultStorage.loadAllAccounts(), []);
  const hasAnyExistingAccount = Object.keys(existingAccounts).length > 0;

  const [mode, setMode] = useState<AuthMode>(hasAnyExistingAccount ? 'login' : 'create');
  const [step, setStep] = useState<AuthStep>('form');
  const [smsConfigured, setSmsConfigured] = useState<boolean>(false);

  // Shared / Create Account fields
  const [createUsername, setCreateUsername] = useState(() =>
    suggestAvailableUsername(existingAccounts)
  );
  const [createCountryCode, setCreateCountryCode] = useState('+91');
  const [createMobile, setCreateMobile] = useState('');
  const [yearLabel, setYearLabel] = useState(YEARS[0]);
  const [department, setDepartment] = useState(DEPARTMENTS[0]);
  const [avatarPreset, setAvatarPreset] = useState<AvatarPresetId>('prism');
  const [customAvatar, setCustomAvatar] = useState<string | undefined>(undefined);
  const [createError, setCreateError] = useState('');

  // Simple Log In fields (only username + mobile)
  const [loginUsername, setLoginUsername] = useState('');
  const [loginCountryCode, setLoginCountryCode] = useState('+91');
  const [loginMobile, setLoginMobile] = useState('');
  const [loginError, setLoginError] = useState('');

  // Forgot Username recovery fields (registered mobile + new unique username)
  const [recoverCountryCode, setRecoverCountryCode] = useState('+91');
  const [recoverMobile, setRecoverMobile] = useState('');
  const [recoverNewUsername, setRecoverNewUsername] = useState('');
  const [recoverError, setRecoverError] = useState('');

  // Optional live SMS OTP state (only used when real SMS provider secrets are configured)
  const [otpInput, setOtpInput] = useState('');
  const [otpError, setOtpError] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(0);
  const [pendingProfile, setPendingProfile] = useState<{
    profile: UserProfile;
    mobile: string;
    countryCode: string;
    isNewAccount: boolean;
    usernameReset?: boolean;
  } | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hostname.endsWith('github.io')) {
      setSmsConfigured(false);
      return;
    }
    let cancelled = false;
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('not-ok'))))
      .then((data: { smsProviderConfigured?: boolean }) => {
        if (!cancelled) setSmsConfigured(Boolean(data.smsProviderConfigured));
      })
      .catch(() => {
        if (!cancelled) setSmsConfigured(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (resendCountdown <= 0) return;
    const id = window.setInterval(() => {
      setResendCountdown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendCountdown]);

  // Real-time username availability check (never exposes any phone number)
  const usernameStatus = useMemo(() => {
    const trimmed = createUsername.trim();
    if (!trimmed) return { state: 'empty' as const, label: 'Pick a unique anonymous username' };
    if (!isValidCampusHandle(trimmed)) {
      return {
        state: 'invalid' as const,
        label: '4–24 characters, start with a letter, letters/numbers/underscores only',
      };
    }
    const freshAccounts = vaultStorage.loadAllAccounts();
    if (isUsernameTaken(trimmed, freshAccounts)) {
      return {
        state: 'taken' as const,
        label: 'Username is already taken — choose another or tap Suggest',
      };
    }
    return { state: 'available' as const, label: 'Username is available' };
  }, [createUsername]);

  const createMobileAlreadyRegistered = useMemo(() => {
    if (!isValidMobileNumber(createMobile)) return false;
    const hash = hashMobileForPrivacy(normalizeMobileNumber(createMobile));
    return Boolean(vaultStorage.loadAccountByMobileHash(hash));
  }, [createMobile]);

  const recoverMatchedAccountId = useMemo(() => {
    if (!isValidMobileNumber(recoverMobile)) return null;
    const hash = hashMobileForPrivacy(normalizeMobileNumber(recoverMobile));
    const found = vaultStorage.loadAccountByMobileHash(hash);
    return found ? found.id : null;
  }, [recoverMobile]);

  const recoverUsernameStatus = useMemo(() => {
    const trimmed = recoverNewUsername.trim();
    if (!trimmed) {
      return { state: 'empty' as const, label: 'Choose a new unique username for your account' };
    }
    if (!isValidCampusHandle(trimmed)) {
      return {
        state: 'invalid' as const,
        label: '4–24 characters, start with a letter, letters/numbers/underscores only',
      };
    }
    const freshAccounts = vaultStorage.loadAllAccounts();
    if (
      isUsernameTaken(trimmed, freshAccounts, {
        excludeUserId: recoverMatchedAccountId || undefined,
      })
    ) {
      return {
        state: 'taken' as const,
        label: 'Username is already taken — choose another or tap Suggest',
      };
    }
    return { state: 'available' as const, label: 'New username is available' };
  }, [recoverNewUsername, recoverMatchedAccountId]);

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setCustomAvatar(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const triggerOtpOrEnter = async (payload: {
    profile: UserProfile;
    mobile: string;
    countryCode: string;
    isNewAccount: boolean;
    usernameReset?: boolean;
  }) => {
    if (!smsConfigured) {
      onComplete(payload.profile, {
        isNewAccount: payload.isNewAccount,
        usernameReset: payload.usernameReset,
      });
      return;
    }

    setSendingOtp(true);
    setOtpError('');
    try {
      const response = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ countryCode: payload.countryCode, mobile: payload.mobile }),
      });
      const data = (await response.json()) as {
        ok?: boolean;
        providerConfigured?: boolean;
        error?: string;
        retryAfterSec?: number;
      };
      if (!response.ok || !data.ok) {
        if (data.providerConfigured === false) {
          setSmsConfigured(false);
          onComplete(payload.profile, {
            isNewAccount: payload.isNewAccount,
            usernameReset: payload.usernameReset,
          });
          return;
        }
        const msg = data.error || 'Could not send verification code. Please try again.';
        if (payload.usernameReset) setRecoverError(msg);
        else if (payload.isNewAccount) setCreateError(msg);
        else setLoginError(msg);
        return;
      }
      setPendingProfile(payload);
      setResendCountdown(data.retryAfterSec || 30);
      setOtpInput('');
      setStep('otp');
    } catch {
      const msg = 'Unable to reach verification server. Please try again.';
      if (payload.usernameReset) setRecoverError(msg);
      else if (payload.isNewAccount) setCreateError(msg);
      else setLoginError(msg);
    } finally {
      setSendingOtp(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    const freshAccounts = vaultStorage.loadAllAccounts();
    const result = createNewAccount(freshAccounts, {
      mobile: createMobile,
      username: createUsername,
      yearLabel,
      department,
      avatarPreset,
      customAvatarDataUrl: customAvatar,
    });

    if (!result.ok) {
      setCreateError(result.error);
      return;
    }

    await triggerOtpOrEnter({
      profile: result.profile,
      mobile: normalizeMobileNumber(createMobile),
      countryCode: createCountryCode,
      isNewAccount: true,
    });
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    const freshAccounts = vaultStorage.loadAllAccounts();
    const result = authenticateExistingAccount(freshAccounts, {
      mobile: loginMobile,
      username: loginUsername,
    });

    if (!result.ok) {
      setLoginError(result.error);
      return;
    }

    await triggerOtpOrEnter({
      profile: result.profile,
      mobile: normalizeMobileNumber(loginMobile),
      countryCode: loginCountryCode,
      isNewAccount: false,
    });
  };

  const handleRecoverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoverError('');
    const freshAccounts = vaultStorage.loadAllAccounts();
    const result = resetUsernameByMobile(freshAccounts, {
      mobile: recoverMobile,
      newUsername: recoverNewUsername,
    });

    if (!result.ok) {
      setRecoverError(result.error);
      return;
    }

    await triggerOtpOrEnter({
      profile: result.profile,
      mobile: normalizeMobileNumber(recoverMobile),
      countryCode: recoverCountryCode,
      isNewAccount: false,
      usernameReset: true,
    });
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingProfile) return;
    const cleaned = otpInput.replace(/\D/g, '');
    if (cleaned.length !== 6) {
      setOtpError('Enter the 6-digit verification code sent to your phone.');
      return;
    }
    setVerifyingOtp(true);
    setOtpError('');
    try {
      const response = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          countryCode: pendingProfile.countryCode,
          mobile: pendingProfile.mobile,
          code: cleaned,
        }),
      });
      const data = (await response.json()) as { valid?: boolean; error?: string };
      if (!response.ok || !data.valid) {
        setOtpError(data.error || 'Incorrect or expired verification code.');
        return;
      }
      onComplete(pendingProfile.profile, {
        isNewAccount: pendingProfile.isNewAccount,
        usernameReset: pendingProfile.usernameReset,
      });
    } catch {
      setOtpError('Could not verify code right now. Please try again.');
    } finally {
      setVerifyingOtp(false);
    }
  };

  const isSeniorPreview = yearLabel === '3rd Year' || yearLabel === '4th Year';

  return (
    <div className="relative z-10 min-h-screen bg-transparent text-slate-100 flex flex-col lg:flex-row">
      {/* Left Interactive Preview & Clear Plain-Language Overview */}
      <aside className="lg:w-[44%] xl:w-[42%] border-b lg:border-b-0 lg:border-r border-white/[0.07] bg-[#0D1322]/64 p-8 sm:p-10 lg:p-14 flex flex-col justify-between gap-10">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center">
              <Lock className="w-4 h-4 text-indigo-400" />
            </div>
            <div>
              <span className="font-display text-xl font-bold tracking-tight text-white block leading-none">
                CampusVault
              </span>
              <span className="text-xs text-slate-400">Anonymous Campus Community</span>
            </div>
          </div>

          <h1
            className="mt-8 font-display text-3xl sm:text-4xl font-bold tracking-tight text-white leading-[1.15]"
            style={{ textWrap: 'balance' }}
          >
            Ask anything, borrow senior notes, stay 100% anonymous.
          </h1>
          <p className="mt-4 text-base text-slate-400 leading-relaxed max-w-md">
            Create your anonymous profile once — next time, just log in with your username and
            mobile number. Your phone number is never visible to anyone.
          </p>

          {/* Live Interactive 3D Profile Card Preview */}
          <TiltCard3D className="mt-8 max-w-md" maxTiltDeg={8}>
            <div className="rounded-2xl bg-[#111827]/95 border border-white/12 p-5 cv-3d-surface">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-4">
                <span className="flex items-center gap-1.5 font-medium text-indigo-300">
                  <Sparkles className="w-3.5 h-3.5" />
                  {mode === 'create'
                    ? 'Live 3D Profile Card'
                    : mode === 'recover'
                      ? 'Mobile Username Recovery'
                      : 'Private Account Access'}
                </span>
                <span className="font-mono text-[11px] text-emerald-400">Phone Hidden</span>
              </div>

              {mode === 'create' ? (
                <div className="flex items-center gap-4">
                  <GeometricAvatar
                    preset={avatarPreset}
                    customUrl={customAvatar}
                    size="lg"
                    alt="Live preview avatar"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-base font-semibold text-white truncate">
                      {createUsername.trim() || 'YourUsername'}
                    </p>
                    <p className="text-xs text-slate-300 mt-0.5 truncate">
                      {yearLabel} · {department}
                    </p>
                    <p className="text-xs text-emerald-400/90 mt-1">
                      {isSeniorPreview ? 'Senior Member · Can share notes' : 'Student Member · Encrypted chat ready'}
                    </p>
                  </div>
                </div>
              ) : mode === 'recover' ? (
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center shrink-0">
                    <KeyRound className="w-5 h-5 text-emerald-300" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-base font-semibold text-white truncate">
                      {recoverNewUsername.trim() || 'Pick a new username'}
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Replaces your forgotten username while keeping your saved DMs and profile intact
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center shrink-0">
                    <LogIn className="w-5 h-5 text-indigo-300" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-base font-semibold text-white truncate">
                      {loginUsername.trim() || 'Returning Student'}
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Restores your saved profile, bookmarks, and private DMs
                    </p>
                  </div>
                </div>
              )}
            </div>
          </TiltCard3D>

          <ul className="mt-8 space-y-3.5 text-sm text-slate-400 max-w-md">
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                <strong className="text-slate-200 font-medium">Unique usernames:</strong> Everyone
                can check if a username is taken without ever seeing anyone&apos;s mobile number.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
              <span>
                <strong className="text-slate-200 font-medium">Private per-account DMs:</strong>{' '}
                Your direct messages belong only to your account and can be closed anytime.
              </span>
            </li>
          </ul>
        </div>

        <p className="text-xs text-slate-500">
          CampusVault · Built for calm, pressure-free campus help
        </p>
      </aside>

      {/* Right Interactive Create / Log In Workspace */}
      <main className="flex-1 flex items-center justify-center p-6 sm:p-8 lg:px-12 lg:py-8 overflow-y-auto bg-[#0B0F19]/28">
        <div className="w-full max-w-lg">
          {step === 'form' && (
            <>
              {/* Clear Two-Mode Switcher */}
              <div
                role="tablist"
                aria-label="Account access mode"
                className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-[#111827]/90 border border-white/10 mb-5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'create'}
                  onClick={() => {
                    setMode('create');
                    setCreateError('');
                    setLoginError('');
                    setRecoverError('');
                  }}
                  className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-medium transition-all ${
                    mode === 'create'
                      ? 'bg-indigo-500 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white hover:bg-white/[0.04]'
                  }`}
                >
                  <UserPlus className="w-4 h-4 shrink-0" />
                  <span>Create Account</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login' || mode === 'recover'}
                  onClick={() => {
                    setMode('login');
                    setCreateError('');
                    setLoginError('');
                    setRecoverError('');
                  }}
                  className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-medium transition-all ${
                    mode === 'login' || mode === 'recover'
                      ? 'bg-indigo-500 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white hover:bg-white/[0.04]'
                  }`}
                >
                  <LogIn className="w-4 h-4 shrink-0" />
                  <span>Log In</span>
                </button>
              </div>

              {/* MODE 1: CREATE ACCOUNT (Full Profile on the spot) */}
              {mode === 'create' && (
                <form onSubmit={handleCreateSubmit} noValidate className="space-y-4">
                  <div>
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight">
                      Create your anonymous profile
                    </h2>
                    <p className="mt-1 text-xs sm:text-sm text-slate-400">
                      Set up your profile once in seconds. Next time, log in with just your username
                      and mobile number.
                    </p>
                  </div>

                  {/* 1. Username with Live Availability Check */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="cv-create-username"
                        className="text-sm font-medium text-slate-200"
                      >
                        1. Pick a unique username
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setCreateUsername(
                            suggestAvailableUsername(vaultStorage.loadAllAccounts())
                          );
                          setCreateError('');
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-400 hover:text-indigo-300 transition-colors"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Suggest available
                      </button>
                    </div>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="cv-create-username"
                        type="text"
                        autoComplete="username"
                        maxLength={24}
                        placeholder="e.g. QuietScholar_402"
                        value={createUsername}
                        onChange={(e) => {
                          setCreateUsername(e.target.value);
                          if (createError) setCreateError('');
                        }}
                        className={`w-full rounded-xl bg-[#111827] border pl-10 pr-10 py-2.5 font-mono text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 transition-colors ${
                          usernameStatus.state === 'taken'
                            ? 'border-rose-500/60 focus:border-rose-400 focus:ring-rose-500/20'
                            : usernameStatus.state === 'available'
                              ? 'border-emerald-500/45 focus:border-emerald-400 focus:ring-emerald-500/20'
                              : 'border-white/10 focus:border-indigo-400 focus:ring-indigo-500/20'
                        }`}
                      />
                      {usernameStatus.state === 'available' && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                      )}
                      {usernameStatus.state === 'taken' && (
                        <XCircle className="w-4 h-4 text-rose-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                      )}
                    </div>
                    <p
                      role={usernameStatus.state === 'taken' ? 'status' : undefined}
                      className={`mt-1.5 text-xs flex items-center gap-1.5 ${
                        usernameStatus.state === 'taken'
                          ? 'text-rose-400 font-medium'
                          : usernameStatus.state === 'available'
                            ? 'text-emerald-400'
                            : 'text-slate-400'
                      }`}
                    >
                      <span>{usernameStatus.label}</span>
                    </p>
                  </div>

                  {/* 2. Mobile Number */}
                  <div>
                    <label
                      htmlFor="cv-create-mobile"
                      className="block text-sm font-medium text-slate-200 mb-1.5"
                    >
                      2. Your 10-digit mobile number{' '}
                      <span className="text-xs font-normal text-slate-500">(kept private)</span>
                    </label>
                    <div className="flex items-stretch gap-2">
                      <label htmlFor="cv-create-country" className="sr-only">
                        Country calling code
                      </label>
                      <select
                        id="cv-create-country"
                        value={createCountryCode}
                        onChange={(e) => setCreateCountryCode(e.target.value)}
                        className="rounded-xl bg-[#111827] border border-white/10 px-3 py-2.5 font-mono text-sm text-slate-200 focus:outline-none focus:border-indigo-400 shrink-0"
                      >
                        {COUNTRY_CODES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                      <div className="relative flex-1">
                        <input
                          id="cv-create-mobile"
                          type="tel"
                          inputMode="numeric"
                          autoComplete="tel-national"
                          maxLength={10}
                          placeholder="9876543210"
                          value={createMobile}
                          onChange={(e) => {
                            setCreateMobile(normalizeMobileNumber(e.target.value));
                            if (createError) setCreateError('');
                          }}
                          className="w-full rounded-xl bg-[#111827] border border-white/10 px-4 py-2.5 font-mono text-base tracking-wider text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20 transition-colors"
                        />
                        <span className="absolute right-3.5 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-500 tabular-nums">
                          {createMobile.length}/10
                        </span>
                      </div>
                    </div>
                    {createMobileAlreadyRegistered && (
                      <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-amber-950/35 border border-amber-500/30 px-3.5 py-2 text-xs text-amber-200">
                        <span>This mobile number already has an account.</span>
                        <button
                          type="button"
                          onClick={() => {
                            setLoginMobile(createMobile);
                            setMode('login');
                            setCreateError('');
                          }}
                          className="font-semibold text-amber-100 underline hover:text-white shrink-0"
                        >
                          Switch to Log In
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 3. Academic Year (Tactile 4-button row) */}
                  <div>
                    <span className="block text-sm font-medium text-slate-200 mb-1.5">
                      3. Academic year
                    </span>
                    <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Academic year">
                      {YEARS.map((yr) => {
                        const active = yearLabel === yr;
                        return (
                          <button
                            key={yr}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => setYearLabel(yr)}
                            className={`py-2 px-2 rounded-xl text-xs font-medium border transition-all ${
                              active
                                ? 'bg-indigo-500/20 border-indigo-400/60 text-white'
                                : 'bg-[#111827] border-white/[0.08] text-slate-400 hover:text-slate-200 hover:border-white/20'
                            }`}
                          >
                            {yr}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 4. Department (Tactile 2-column selector) */}
                  <div>
                    <span className="block text-sm font-medium text-slate-200 mb-1.5">
                      4. Department
                    </span>
                    <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Department">
                      {DEPARTMENTS.map((dept) => {
                        const active = department === dept;
                        return (
                          <button
                            key={dept}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => setDepartment(dept)}
                            className={`py-2 px-3 rounded-xl text-xs font-medium border text-left transition-all truncate ${
                              active
                                ? 'bg-indigo-500/20 border-indigo-400/60 text-white'
                                : 'bg-[#111827] border-white/[0.08] text-slate-400 hover:text-slate-200 hover:border-white/20'
                            }`}
                          >
                            {dept}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 5. Avatar Picker + Optional Upload */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-sm font-medium text-slate-200">
                        5. Pick an avatar{' '}
                        <span className="text-xs font-normal text-slate-500">(optional photo)</span>
                      </span>
                      <label className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-300 hover:text-indigo-200 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload photo</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleAvatarUpload}
                          className="sr-only"
                        />
                      </label>
                    </div>
                    <div
                      className="grid grid-cols-4 gap-2"
                      role="radiogroup"
                      aria-label="Geometric avatar presets"
                    >
                      {AVATAR_PRESETS.map((preset) => {
                        const selected = !customAvatar && avatarPreset === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            aria-label={`Select ${preset.label} avatar`}
                            onClick={() => {
                              setCustomAvatar(undefined);
                              setAvatarPreset(preset.id);
                            }}
                            className={`flex flex-col items-center gap-1 p-2 rounded-xl border transition-all ${
                              selected
                                ? 'bg-indigo-500/20 border-indigo-400/60 text-white scale-[1.02]'
                                : 'bg-[#111827] border-white/[0.08] text-slate-400 hover:border-white/20 hover:text-slate-200'
                            }`}
                          >
                            <GeometricAvatar preset={preset.id} size="sm" />
                            <span className="text-[11px]">{preset.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    {customAvatar && (
                      <div className="mt-1.5 flex items-center justify-between text-xs text-slate-400">
                        <span>Custom photo selected</span>
                        <button
                          type="button"
                          onClick={() => setCustomAvatar(undefined)}
                          className="text-rose-400 hover:text-rose-300 underline"
                        >
                          Remove photo
                        </button>
                      </div>
                    )}
                  </div>

                  {createError && (
                    <p
                      role="alert"
                      className="rounded-xl bg-rose-950/40 border border-rose-500/35 px-3.5 py-2 flex items-center gap-2 text-xs text-rose-200"
                    >
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>{createError}</span>
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={sendingOtp || usernameStatus.state === 'taken'}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm px-5 py-3 transition-colors"
                  >
                    {sendingOtp ? 'Sending Verification Code…' : 'Create Account & Enter CampusVault'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}

              {/* MODE 2: SIMPLE LOG IN (Only Username + Mobile Number) */}
              {mode === 'login' && (
                <form onSubmit={handleLoginSubmit} noValidate className="space-y-6">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-white tracking-tight">
                      Welcome back
                    </h2>
                    <p className="mt-1.5 text-sm text-slate-400">
                      Log in with just your registered username and 10-digit mobile number.
                    </p>
                  </div>

                  {!hasAnyExistingAccount && (
                    <div className="rounded-xl bg-indigo-500/10 border border-indigo-400/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <p className="text-xs text-indigo-100/90 leading-relaxed">
                        First time on this link? Create your anonymous profile once on this browser,
                        then log in anytime with just your username and mobile number.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          if (loginUsername.trim()) setCreateUsername(loginUsername.trim());
                          if (loginMobile.trim()) setCreateMobile(loginMobile.trim());
                          setLoginError('');
                          setMode('create');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors"
                      >
                        Create Account →
                      </button>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label
                        htmlFor="cv-login-username"
                        className="text-sm font-medium text-slate-200"
                      >
                        Username
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setRecoverMobile(loginMobile);
                          setRecoverCountryCode(loginCountryCode);
                          setRecoverNewUsername('');
                          setRecoverError('');
                          setLoginError('');
                          setMode('recover');
                        }}
                        className="text-xs font-medium text-indigo-400 hover:text-indigo-300 transition-colors"
                      >
                        Forgot username?
                      </button>
                    </div>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="cv-login-username"
                        type="text"
                        autoComplete="username"
                        maxLength={24}
                        placeholder="Enter your username"
                        value={loginUsername}
                        onChange={(e) => {
                          setLoginUsername(e.target.value);
                          if (loginError) setLoginError('');
                        }}
                        className="w-full rounded-xl bg-[#111827] border border-white/10 pl-10 pr-4 py-3 font-mono text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20 transition-colors"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="cv-login-mobile"
                      className="block text-sm font-medium text-slate-200 mb-2"
                    >
                      Mobile number
                    </label>
                    <div className="flex items-stretch gap-2">
                      <label htmlFor="cv-login-country" className="sr-only">
                        Country calling code
                      </label>
                      <select
                        id="cv-login-country"
                        value={loginCountryCode}
                        onChange={(e) => setLoginCountryCode(e.target.value)}
                        className="rounded-xl bg-[#111827] border border-white/10 px-3 py-3 font-mono text-sm text-slate-200 focus:outline-none focus:border-indigo-400 shrink-0"
                      >
                        {COUNTRY_CODES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                      <div className="relative flex-1">
                        <input
                          id="cv-login-mobile"
                          type="tel"
                          inputMode="numeric"
                          autoComplete="tel-national"
                          maxLength={10}
                          placeholder="9876543210"
                          value={loginMobile}
                          onChange={(e) => {
                            setLoginMobile(normalizeMobileNumber(e.target.value));
                            if (loginError) setLoginError('');
                          }}
                          className="w-full rounded-xl bg-[#111827] border border-white/10 px-4 py-3 font-mono text-base tracking-wider text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20 transition-colors"
                        />
                        <span className="absolute right-3.5 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-500 tabular-nums">
                          {loginMobile.length}/10
                        </span>
                      </div>
                    </div>
                  </div>

                  {loginError && (
                    <div
                      role="alert"
                      className="rounded-xl bg-rose-950/40 border border-rose-500/35 px-3.5 py-2.5 text-xs text-rose-200 space-y-2"
                    >
                      <p className="flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                        <span>{loginError}</span>
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setRecoverMobile(loginMobile);
                          setRecoverCountryCode(loginCountryCode);
                          setRecoverNewUsername('');
                          setRecoverError('');
                          setLoginError('');
                          setMode('recover');
                        }}
                        className="text-indigo-300 hover:text-white font-medium underline"
                      >
                        Forgot your username? Reset it with your mobile number
                      </button>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={sendingOtp}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-60 text-white font-semibold text-sm px-5 py-3.5 transition-colors"
                  >
                    {sendingOtp ? 'Sending Verification Code…' : 'Log In to CampusVault'}
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <p className="text-center text-xs text-slate-400">
                    New to CampusVault?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('create');
                        setLoginError('');
                      }}
                      className="text-indigo-400 hover:text-indigo-300 font-medium underline"
                    >
                      Create your account first
                    </button>
                  </p>
                </form>
              )}

              {/* MODE 3: FORGOT USERNAME — CHANGE VIA REGISTERED MOBILE NUMBER */}
              {mode === 'recover' && (
                <form onSubmit={handleRecoverSubmit} noValidate className="space-y-5">
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('login');
                        setRecoverError('');
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white mb-3 transition-colors"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back to Log In
                    </button>
                    <h2 className="font-display text-2xl font-bold text-white tracking-tight">
                      Change forgotten username
                    </h2>
                    <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
                      Enter your registered 10-digit mobile number and choose a new unique username.
                      Your profile, DMs, and saved study materials stay untouched.
                    </p>
                  </div>

                  {/* 1. Registered Mobile Number */}
                  <div>
                    <label
                      htmlFor="cv-recover-mobile"
                      className="block text-sm font-medium text-slate-200 mb-2"
                    >
                      1. Registered mobile number
                    </label>
                    <div className="flex items-stretch gap-2">
                      <label htmlFor="cv-recover-country" className="sr-only">
                        Country calling code
                      </label>
                      <select
                        id="cv-recover-country"
                        value={recoverCountryCode}
                        onChange={(e) => setRecoverCountryCode(e.target.value)}
                        className="rounded-xl bg-[#111827] border border-white/10 px-3 py-3 font-mono text-sm text-slate-200 focus:outline-none focus:border-indigo-400 shrink-0"
                      >
                        {COUNTRY_CODES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                      <div className="relative flex-1">
                        <input
                          id="cv-recover-mobile"
                          type="tel"
                          inputMode="numeric"
                          autoComplete="tel-national"
                          maxLength={10}
                          placeholder="9876543210"
                          value={recoverMobile}
                          onChange={(e) => {
                            setRecoverMobile(normalizeMobileNumber(e.target.value));
                            if (recoverError) setRecoverError('');
                          }}
                          className={`w-full rounded-xl bg-[#111827] border px-4 py-3 font-mono text-base tracking-wider text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 transition-colors ${
                            isValidMobileNumber(recoverMobile)
                              ? recoverMatchedAccountId
                                ? 'border-emerald-500/45 focus:border-emerald-400 focus:ring-emerald-500/20'
                                : 'border-amber-500/50 focus:border-amber-400 focus:ring-amber-500/20'
                              : 'border-white/10 focus:border-indigo-400 focus:ring-indigo-500/20'
                          }`}
                        />
                        <span className="absolute right-3.5 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-500 tabular-nums">
                          {recoverMobile.length}/10
                        </span>
                      </div>
                    </div>
                    {isValidMobileNumber(recoverMobile) && recoverMatchedAccountId && (
                      <p className="mt-2 text-xs text-emerald-400 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Account verified for this number — pick your new username below.</span>
                      </p>
                    )}
                    {isValidMobileNumber(recoverMobile) && !recoverMatchedAccountId && (
                      <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-amber-950/35 border border-amber-500/30 px-3.5 py-2 text-xs text-amber-200">
                        <span>No account registered with this number yet.</span>
                        <button
                          type="button"
                          onClick={() => {
                            setCreateMobile(recoverMobile);
                            setMode('create');
                            setRecoverError('');
                          }}
                          className="font-semibold text-amber-100 underline hover:text-white shrink-0"
                        >
                          Create Account
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 2. New Unique Username */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label
                        htmlFor="cv-recover-username"
                        className="text-sm font-medium text-slate-200"
                      >
                        2. New unique username
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setRecoverNewUsername(
                            suggestAvailableUsername(vaultStorage.loadAllAccounts())
                          );
                          setRecoverError('');
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-400 hover:text-indigo-300 transition-colors"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Suggest available
                      </button>
                    </div>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="cv-recover-username"
                        type="text"
                        autoComplete="username"
                        maxLength={24}
                        placeholder="e.g. FreshScholar_808"
                        value={recoverNewUsername}
                        onChange={(e) => {
                          setRecoverNewUsername(e.target.value);
                          if (recoverError) setRecoverError('');
                        }}
                        className={`w-full rounded-xl bg-[#111827] border pl-10 pr-10 py-3 font-mono text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 transition-colors ${
                          recoverUsernameStatus.state === 'taken'
                            ? 'border-rose-500/60 focus:border-rose-400 focus:ring-rose-500/20'
                            : recoverUsernameStatus.state === 'available'
                              ? 'border-emerald-500/45 focus:border-emerald-400 focus:ring-emerald-500/20'
                              : 'border-white/10 focus:border-indigo-400 focus:ring-indigo-500/20'
                        }`}
                      />
                      {recoverUsernameStatus.state === 'available' && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                      )}
                      {recoverUsernameStatus.state === 'taken' && (
                        <XCircle className="w-4 h-4 text-rose-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                      )}
                    </div>
                    <p
                      role={recoverUsernameStatus.state === 'taken' ? 'status' : undefined}
                      className={`mt-2 text-xs ${
                        recoverUsernameStatus.state === 'taken'
                          ? 'text-rose-400 font-medium'
                          : recoverUsernameStatus.state === 'available'
                            ? 'text-emerald-400'
                            : 'text-slate-400'
                      }`}
                    >
                      {recoverUsernameStatus.label}
                    </p>
                  </div>

                  {recoverError && (
                    <p
                      role="alert"
                      className="rounded-xl bg-rose-950/40 border border-rose-500/35 px-3.5 py-2.5 flex items-center gap-2 text-xs text-rose-200"
                    >
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>{recoverError}</span>
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={sendingOtp || recoverUsernameStatus.state === 'taken'}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm px-5 py-3.5 transition-colors"
                  >
                    {sendingOtp ? 'Sending Verification Code…' : 'Update Username & Log In'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}
            </>
          )}

          {step === 'otp' && pendingProfile && (
            <form onSubmit={handleVerifyOtp} noValidate className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-white tracking-tight">
                  Enter verification code
                </h2>
                <p className="mt-1.5 text-sm text-slate-400">
                  Enter the 6-digit SMS code sent to{' '}
                  <span className="font-mono text-slate-200">
                    {pendingProfile.countryCode} ••••••{pendingProfile.mobile.slice(-4)}
                  </span>
                  .
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="cv-otp-input" className="block text-sm font-medium text-slate-300">
                    6-digit SMS code
                  </label>
                  <button
                    type="button"
                    disabled={resendCountdown > 0 || sendingOtp}
                    onClick={() => triggerOtpOrEnter(pendingProfile)}
                    className="text-xs text-indigo-400 hover:text-indigo-300 disabled:text-slate-500 transition-colors font-mono tabular-nums"
                  >
                    {resendCountdown > 0 ? `Resend in ${resendCountdown}s` : 'Resend SMS'}
                  </button>
                </div>
                <input
                  id="cv-otp-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="Enter 6-digit code"
                  value={otpInput}
                  onChange={(e) => {
                    setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                    if (otpError) setOtpError('');
                  }}
                  className="w-full rounded-xl bg-[#111827] border border-white/10 px-4 py-3 font-mono text-lg tracking-[0.25em] text-white placeholder:text-slate-500 placeholder:tracking-normal placeholder:text-sm focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20 transition-colors"
                />
                {otpError && (
                  <p role="alert" className="mt-2 text-xs text-rose-400">
                    {otpError}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setOtpError('');
                    setStep('form');
                  }}
                  className="px-4 py-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-sm font-medium text-slate-300 transition-colors"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={verifyingOtp}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-60 text-white font-semibold text-sm px-5 py-3 transition-colors"
                >
                  {verifyingOtp ? 'Verifying…' : 'Verify & Continue'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  );
};
