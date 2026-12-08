import React from 'react';
import type { AvatarPresetId } from '../types/index';

export const AVATAR_PRESETS: { id: AvatarPresetId; label: string }[] = [
  { id: 'prism', label: 'Prism' },
  { id: 'orbit', label: 'Orbit' },
  { id: 'hex', label: 'Hexagon' },
  { id: 'wave', label: 'Waveform' },
  { id: 'lattice', label: 'Lattice' },
  { id: 'monolith', label: 'Monolith' },
  { id: 'nova', label: 'Compass' },
  { id: 'cipher', label: 'Cipher' },
];

interface GeometricAvatarProps {
  preset: AvatarPresetId;
  customUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  alt?: string;
  isBot?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<GeometricAvatarProps['size']>, string> = {
  xs: 'w-6 h-6 rounded-md',
  sm: 'w-8 h-8 rounded-lg',
  md: 'w-10 h-10 rounded-xl',
  lg: 'w-14 h-14 rounded-2xl',
};

export const GeometricAvatar: React.FC<GeometricAvatarProps> = ({
  preset,
  customUrl,
  size = 'sm',
  alt = 'Campus handle avatar',
  isBot = false,
}) => {
  const [imgFailed, setImgFailed] = React.useState(false);

  if (customUrl && !imgFailed) {
    return (
      <img
        src={customUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        draggable={false}
        className={`${SIZE_CLASSES[size]} object-cover border border-white/10 shrink-0 cv-protected-media`}
      />
    );
  }

  return (
    <div
      className={`${SIZE_CLASSES[size]} shrink-0 overflow-hidden border ${
        isBot ? 'border-emerald-400/30 bg-emerald-950/60' : 'border-white/10 bg-[#131B2E]'
      } flex items-center justify-center`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 40" className="w-full h-full">
        {preset === 'prism' && (
          <>
            <rect width="40" height="40" fill="#131B2E" />
            <polygon points="20,7 33,30 7,30" fill="none" stroke="#818CF8" strokeWidth="2.2" />
            <polygon points="20,14 27,27 13,27" fill="#6366F1" fillOpacity="0.35" />
          </>
        )}
        {preset === 'orbit' && (
          <>
            <rect width="40" height="40" fill="#0F1A24" />
            <circle cx="20" cy="20" r="11" fill="none" stroke="#34D399" strokeWidth="1.8" strokeDasharray="4 3" />
            <circle cx="20" cy="20" r="5" fill="#10B981" fillOpacity="0.65" />
            <circle cx="29" cy="13" r="2.2" fill="#A7F3D0" />
          </>
        )}
        {preset === 'hex' && (
          <>
            <rect width="40" height="40" fill="#151829" />
            <polygon
              points="20,6 32,13 32,27 20,34 8,27 8,13"
              fill="#4F46E5"
              fillOpacity="0.22"
              stroke="#A5B4FC"
              strokeWidth="2"
            />
            <circle cx="20" cy="20" r="3.5" fill="#818CF8" />
          </>
        )}
        {preset === 'wave' && (
          <>
            <rect width="40" height="40" fill="#111A27" />
            <path d="M6 16 Q13 9 20 16 T34 16" fill="none" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M6 24 Q13 17 20 24 T34 24" fill="none" stroke="#818CF8" strokeWidth="2.2" strokeLinecap="round" />
          </>
        )}
        {preset === 'lattice' && (
          <>
            <rect width="40" height="40" fill="#121B22" />
            <rect x="10" y="10" width="9" height="9" rx="2" fill="#34D399" fillOpacity="0.7" />
            <rect x="21" y="10" width="9" height="9" rx="2" fill="none" stroke="#64748B" strokeWidth="1.6" />
            <rect x="10" y="21" width="9" height="9" rx="2" fill="none" stroke="#64748B" strokeWidth="1.6" />
            <rect x="21" y="21" width="9" height="9" rx="2" fill="#6366F1" fillOpacity="0.75" />
          </>
        )}
        {preset === 'monolith' && (
          <>
            <rect width="40" height="40" fill="#161824" />
            <rect x="12" y="8" width="6" height="24" rx="2" fill="#818CF8" />
            <rect x="22" y="14" width="6" height="18" rx="2" fill="#34D399" fillOpacity="0.7" />
          </>
        )}
        {preset === 'nova' && (
          <>
            <rect width="40" height="40" fill="#141929" />
            <path d="M20 7 L23.5 16.5 L33 20 L23.5 23.5 L20 33 L16.5 23.5 L7 20 L16.5 16.5 Z" fill="#6366F1" fillOpacity="0.35" stroke="#C7D2FE" strokeWidth="1.6" />
          </>
        )}
        {preset === 'cipher' && (
          <>
            <rect width="40" height="40" fill="#0B1F1C" />
            <path
              d="M20 7 L30 11.5 V20.5 C30 26.8 25.6 31.3 20 33 C14.4 31.3 10 26.8 10 20.5 V11.5 L20 7 Z"
              fill="#10B981"
              fillOpacity="0.22"
              stroke="#34D399"
              strokeWidth="2"
            />
            <path d="M16 20 L19 23 L25 16.5" fill="none" stroke="#A7F3D0" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}
      </svg>
    </div>
  );
};
