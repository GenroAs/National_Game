import React from 'react';

export const TundukCrest: React.FC<{ className?: string }> = ({ className = 'w-11 h-11' }) => (
  <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    <circle cx="32" cy="32" r="28" stroke="#d49b4a" strokeWidth="2.5" fill="rgba(16,20,26,0.65)" />
    <circle cx="32" cy="32" r="21" stroke="#ece4d4" strokeOpacity="0.45" strokeWidth="1.4" />
    {/* Tunduk lattice bars */}
    <path d="M13 24 C24 30, 40 30, 51 24" stroke="#d49b4a" strokeWidth="2.2" />
    <path d="M13 32 C24 38, 40 38, 51 32" stroke="#d49b4a" strokeWidth="2.2" />
    <path d="M14 40 C24 46, 40 46, 50 40" stroke="#d49b4a" strokeWidth="1.8" />
    <path d="M24 13 C30 24, 30 40, 24 51" stroke="#d49b4a" strokeWidth="2.2" />
    <path d="M32 13 C38 24, 38 40, 32 51" stroke="#d49b4a" strokeWidth="2.2" />
    <path d="M40 14 C46 24, 46 40, 40 50" stroke="#d49b4a" strokeWidth="1.8" />
    {/* Subtle cardinal rays */}
    <circle cx="32" cy="32" r="3.5" fill="#ece4d4" />
  </svg>
);

export const CornerFiligree: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
    <path d="M2 34 V6 C2 3.8 3.8 2 6 2 H34" stroke="#d49b4a" strokeWidth="1.8" strokeOpacity="0.8" />
    <path d="M8 22 V10 H20" stroke="#d49b4a" strokeWidth="1.2" strokeOpacity="0.5" />
    <path d="M10 16 C14 16 16 14 16 10" stroke="#ece4d4" strokeWidth="1.1" strokeOpacity="0.45" />
    <circle cx="10" cy="10" r="2" fill="#d49b4a" />
  </svg>
);

export const FlashlightIcon: React.FC<{ on: boolean; className?: string }> = ({
  on,
  className = 'w-5 h-5',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M7 10L11 6L18 13L14 17L7 10Z"
      fill={on ? '#d49b4a' : 'rgba(236,228,212,0.18)'}
      stroke="#ece4d4"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path d="M5 12L8 9L15 16L12 19L5 12Z" stroke="#ece4d4" strokeWidth="1.5" strokeLinejoin="round" />
    {on && (
      <>
        <path d="M17 5L20 2" stroke="#f6d591" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M19 9L22 8" stroke="#f6d591" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M14 4L14.5 1.5" stroke="#f6d591" strokeWidth="1.6" strokeLinecap="round" />
      </>
    )}
  </svg>
);

export const HairStrandIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M6 19C8 14 10 15 12 10C14 5 16 7 18 4"
      stroke="#f1c875"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <path
      d="M9 20C11 15 13 16 15 11C17 6 18 8 20 5"
      stroke="#ece4d4"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeOpacity="0.8"
    />
  </svg>
);

export const BatteryIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="4" y="7" width="14" height="10" rx="2" stroke="#ece4d4" strokeWidth="1.5" />
    <path d="M19.5 10V14" stroke="#ece4d4" strokeWidth="2" strokeLinecap="round" />
    <rect x="6.5" y="9.5" width="9" height="5" rx="0.5" fill="#d49b4a" />
  </svg>
);

export const TumarPipIcon: React.FC<{ filled: boolean; className?: string }> = ({
  filled,
  className = 'w-4 h-4',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 3L21 19H3L12 3Z"
      fill={filled ? '#d49b4a' : 'rgba(20,24,30,0.65)'}
      stroke={filled ? '#f6dfb0' : 'rgba(236,228,212,0.32)'}
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    {filled && <circle cx="12" cy="14" r="2.2" fill="#18120a" />}
  </svg>
);

export const SoundIcon: React.FC<{ muted: boolean; className?: string }> = ({
  muted,
  className = 'w-4 h-4',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M5 9H9L14 5V19L9 15H5V9Z" stroke="#ece4d4" strokeWidth="1.6" strokeLinejoin="round" />
    {muted ? (
      <path d="M17 9L21 15M21 9L17 15" stroke="#d47260" strokeWidth="1.8" strokeLinecap="round" />
    ) : (
      <path d="M17 9C18.5 10.5 18.5 13.5 17 15M19.5 6.5C22.2 9.2 22.2 14.8 19.5 17.5" stroke="#d49b4a" strokeWidth="1.6" strokeLinecap="round" />
    )}
  </svg>
);

export const PauseIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="6" y="5" width="4" height="14" rx="1" fill="#ece4d4" />
    <rect x="14" y="5" width="4" height="14" rx="1" fill="#ece4d4" />
  </svg>
);

export const BagIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M5 9H19L18 20H6L5 9Z" stroke="#ece4d4" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M9 9V7C9 5.3 10.3 4 12 4C13.7 4 15 5.3 15 7V9" stroke="#d49b4a" strokeWidth="1.6" />
  </svg>
);

export const KyrgyzstanMapSilhouette: React.FC<{ className?: string }> = ({
  className = 'w-full h-auto',
}) => (
  <svg viewBox="0 0 360 175" fill="none" className={className} aria-hidden="true">
    {/* Stylized Kyrgyzstan outline */}
    <path
      d="M24 124 L48 114 L64 98 L98 95 L126 76 L154 64 L182 54 L220 44 L256 42 L288 30 L322 44 L344 58 L322 76 L300 84 L280 100 L248 106 L228 118 L190 120 L164 134 L128 134 L106 146 L72 150 L44 142 Z"
      fill="rgba(26, 33, 44, 0.78)"
      stroke="rgba(212, 155, 74, 0.55)"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    {/* Issyk-Kul lake silhouette */}
    <ellipse cx="268" cy="60" rx="22" ry="8" fill="rgba(76, 114, 150, 0.45)" stroke="rgba(160, 198, 232, 0.4)" strokeWidth="1" />
    {/* Stage route curve */}
    <path
      d="M192 58 Q168 82 146 96 T80 122 T212 88 T268 62"
      stroke="rgba(212,155,74,0.32)"
      strokeWidth="1.4"
      strokeDasharray="4 4"
      fill="none"
    />
    {/* 1. Burana (Active / Unlocked) */}
    <circle cx="194" cy="57" r="7" fill="#d49b4a" stroke="#fff3d4" strokeWidth="1.8" />
    <text x="194" y="42" textAnchor="middle" fill="#f3e6ca" fontSize="10" fontWeight="600">
      1
    </text>
    {/* 2-5 Locked stages */}
    {[
      { x: 164, y: 112, label: '2' }, // Tash-Rabat
      { x: 82, y: 120, label: '3' },  // Sulaiman-Too
      { x: 215, y: 86, label: '4' },  // Night Jailoo
      { x: 268, y: 60, label: '5' },  // Issyk-Kul
    ].map((pt) => (
      <g key={pt.label} opacity="0.58">
        <circle cx={pt.x} cy={pt.y} r="5.5" fill="#232a36" stroke="#a69f92" strokeWidth="1.4" />
        <text x={pt.x} y={pt.y - 9} textAnchor="middle" fill="#a69f92" fontSize="9.5">
          {pt.label}
        </text>
      </g>
    ))}
  </svg>
);
