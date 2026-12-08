import React, { useMemo, useState } from 'react';
import { CheckCircle2, RefreshCw, Upload, X, XCircle } from 'lucide-react';
import { vaultStorage } from '../services/storageService';
import type { AvatarPresetId, UserProfile } from '../types/index';
import { isUsernameTaken, suggestAvailableUsername } from '../utils/accounts';
import { isValidCampusHandle } from '../utils/moderation';
import { AVATAR_PRESETS, GeometricAvatar } from './Avatars';

interface ProfileModalProps {
  open: boolean;
  user: UserProfile;
  onSave: (updated: UserProfile) => void;
  onClose: () => void;
}

const DEPARTMENTS = [
  'Anonymous',
  'Computer Science',
  'Electronics & ECE',
  'Mechanical Eng.',
  'Applied Physics',
  'Mathematics & Computing',
  'Biotechnology',
];

const YEARS = ['Campus Member', '1st Year', '2nd Year', '3rd Year', '4th Year'];

export const ProfileModal: React.FC<ProfileModalProps> = ({
  open,
  user,
  onSave,
  onClose,
}) => {
  const [handle, setHandle] = useState(user.handle);
  const [yearLabel, setYearLabel] = useState(user.yearLabel);
  const [department, setDepartment] = useState(user.department);
  const [avatarPreset, setAvatarPreset] = useState<AvatarPresetId>(user.avatarPreset);
  const [customAvatar, setCustomAvatar] = useState<string | undefined>(user.customAvatarDataUrl);
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (open) {
      setHandle(user.handle);
      setYearLabel(user.yearLabel);
      setDepartment(user.department);
      setAvatarPreset(user.avatarPreset);
      setCustomAvatar(user.customAvatarDataUrl);
      setError('');
    }
  }, [open, user]);

  const handleTaken = useMemo(() => {
    const trimmed = handle.trim();
    if (!trimmed || !isValidCampusHandle(trimmed)) return false;
    return isUsernameTaken(trimmed, vaultStorage.loadAllAccounts(), {
      excludeUserId: user.id,
    });
  }, [handle, user.id]);

  if (!open) return null;

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setCustomAvatar(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = handle.trim();
    if (!isValidCampusHandle(trimmed)) {
      setError(
        'Username must be 4–24 characters, start with a letter, and use only letters, numbers, or underscores.'
      );
      return;
    }
    if (isUsernameTaken(trimmed, vaultStorage.loadAllAccounts(), { excludeUserId: user.id })) {
      setError('This username is already taken. Please pick another username.');
      return;
    }

    const isSenior = yearLabel === '3rd Year' || yearLabel === '4th Year';
    onSave({
      ...user,
      handle: trimmed,
      yearLabel,
      department,
      role: isSenior ? 'senior' : 'student',
      avatarPreset,
      customAvatarDataUrl: customAvatar,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#111827] border border-white/12 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <div>
            <h2 id="profile-modal-title" className="font-display text-base font-semibold text-white">
              Anonymous Campus Identity
            </h2>
            <p className="text-xs text-slate-400">
              Mobile ending in <span className="font-mono">••••{user.mobileLast4}</span> · never shown to peers
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close identity editor"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="profile-handle" className="text-xs font-medium text-slate-300">
                Username
              </label>
              <button
                type="button"
                onClick={() => {
                  setHandle(suggestAvailableUsername(vaultStorage.loadAllAccounts()));
                  setError('');
                }}
                className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300"
              >
                <RefreshCw className="w-3 h-3" />
                Suggest
              </button>
            </div>
            <div className="relative">
              <input
                id="profile-handle"
                type="text"
                maxLength={24}
                value={handle}
                onChange={(e) => {
                  setHandle(e.target.value);
                  if (error) setError('');
                }}
                className={`w-full rounded-xl bg-[#0B0F19] border px-3.5 py-2.5 pr-9 font-mono text-sm text-white focus:outline-none ${
                  handleTaken
                    ? 'border-rose-500/60 focus:border-rose-400'
                    : 'border-white/10 focus:border-indigo-400'
                }`}
              />
              {handleTaken ? (
                <XCircle className="w-4 h-4 text-rose-400 absolute right-3 top-1/2 -translate-y-1/2" />
              ) : (
                isValidCampusHandle(handle.trim()) && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 absolute right-3 top-1/2 -translate-y-1/2" />
                )
              )}
            </div>
            {handleTaken && !error && (
              <p role="status" className="mt-1.5 text-xs text-rose-400">
                That username is already taken — choose another.
              </p>
            )}
            {error && (
              <p role="alert" className="mt-1.5 text-xs text-rose-400">
                {error}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="profile-year" className="block text-xs font-medium text-slate-400 mb-1.5">
                Academic Year
              </label>
              <select
                id="profile-year"
                value={yearLabel}
                onChange={(e) => setYearLabel(e.target.value)}
                className="w-full rounded-xl bg-[#0B0F19] border border-white/10 px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-indigo-400"
              >
                {YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="profile-dept" className="block text-xs font-medium text-slate-400 mb-1.5">
                Department
              </label>
              <select
                id="profile-dept"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full rounded-xl bg-[#0B0F19] border border-white/10 px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-indigo-400"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-300">Avatar · optional</span>
              <label className="inline-flex items-center gap-1.5 text-xs text-indigo-300 hover:text-indigo-200 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload photo</span>
                <input type="file" accept="image/*" onChange={handleUpload} className="sr-only" />
              </label>
            </div>
            <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Change avatar preset">
              {AVATAR_PRESETS.map((preset) => {
                const selected = !customAvatar && avatarPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => {
                      setCustomAvatar(undefined);
                      setAvatarPreset(preset.id);
                    }}
                    className={`flex flex-col items-center gap-1 p-2 rounded-xl border transition-colors ${
                      selected
                        ? 'bg-indigo-500/15 border-indigo-400/60 text-white'
                        : 'bg-[#0B0F19] border-white/[0.07] text-slate-400 hover:border-white/20'
                    }`}
                  >
                    <GeometricAvatar preset={preset.id} size="sm" />
                    <span className="text-[11px]">{preset.label}</span>
                  </button>
                );
              })}
            </div>
            {customAvatar && (
              <div className="mt-2.5 flex items-center justify-between text-xs text-slate-400">
                <span>Custom photo active</span>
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

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/[0.07]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-xs font-medium text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-medium text-white transition-colors"
            >
              Save Identity
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
