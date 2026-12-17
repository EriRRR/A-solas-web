import React from 'react';
import type { PoseCatalogItem } from '../data/posesCatalog';

interface Props {
  artType: PoseCatalogItem['artType'];
  className?: string;
}

export const PoseIllustration: React.FC<Props> = ({ artType, className = 'w-full h-36' }) => {
  const renderPaths = () => {
    switch (artType) {
      case 'lotus':
        return (
          <>
            {/* Cushion & horizon */}
            <path d="M44 108C74 100 146 100 176 108" stroke="#F7EDEF" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" />
            <ellipse cx="110" cy="112" rx="56" ry="7" fill="#F7EDEF" fillOpacity="0.06" />
            {/* Partner A (Gold) seated */}
            <circle cx="122" cy="40" r="10.5" fill="#D7B16D" fillOpacity="0.18" stroke="#D7B16D" strokeWidth="2.3" />
            <path
              d="M120 53C135 55 144 68 140 94C132 102 114 103 96 100"
              fill="#D7B16D"
              fillOpacity="0.14"
              stroke="#D7B16D"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
            <path d="M122 62C112 68 102 70 92 66" stroke="#D7B16D" strokeWidth="2.2" strokeLinecap="round" />
            {/* Partner B (Rose) facing on lap */}
            <circle cx="96" cy="42" r="10.5" fill="#E45B70" fillOpacity="0.2" stroke="#E45B70" strokeWidth="2.3" />
            <path
              d="M96 55C84 58 78 72 82 96C94 103 114 103 128 96"
              fill="#E45B70"
              fillOpacity="0.16"
              stroke="#E45B70"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
            <path d="M98 63C110 66 122 62 128 56" stroke="#E45B70" strokeWidth="2.2" strokeLinecap="round" />
          </>
        );
      case 'spoon':
        return (
          <>
            <path d="M36 104H184" stroke="#F7EDEF" strokeOpacity="0.3" strokeWidth="2" strokeLinecap="round" />
            <path d="M40 94C52 88 64 88 76 92" stroke="#F7EDEF" strokeOpacity="0.25" strokeWidth="1.8" strokeLinecap="round" />
            {/* Outer partner (Gold) */}
            <circle cx="66" cy="60" r="10" fill="#D7B16D" fillOpacity="0.18" stroke="#D7B16D" strokeWidth="2.3" />
            <path
              d="M72 70C96 63 126 68 156 83C146 96 116 98 84 93"
              fill="#D7B16D"
              fillOpacity="0.14"
              stroke="#D7B16D"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
            <path d="M84 74C98 80 112 80 124 76" stroke="#D7B16D" strokeWidth="2" strokeLinecap="round" />
            {/* Inner partner (Rose) */}
            <circle cx="92" cy="66" r="9.5" fill="#E45B70" fillOpacity="0.22" stroke="#E45B70" strokeWidth="2.3" />
            <path
              d="M98 76C120 71 144 76 168 90C154 100 126 102 100 96"
              fill="#E45B70"
              fillOpacity="0.16"
              stroke="#E45B70"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
          </>
        );
      case 'missionary':
        return (
          <>
            <path d="M34 102H186" stroke="#F7EDEF" strokeOpacity="0.32" strokeWidth="2" strokeLinecap="round" />
            <ellipse cx="56" cy="96" rx="18" ry="5" stroke="#F7EDEF" strokeOpacity="0.25" strokeWidth="1.8" />
            {/* Reclined partner (Rose) */}
            <circle cx="64" cy="84" r="10" fill="#E45B70" fillOpacity="0.2" stroke="#E45B70" strokeWidth="2.3" />
            <path
              d="M74 90C102 90 132 90 164 84C162 96 130 98 80 96"
              fill="#E45B70"
              fillOpacity="0.15"
              stroke="#E45B70"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
            <path d="M126 90C134 78 144 78 156 88" stroke="#E45B70" strokeWidth="2.1" strokeLinecap="round" />
            {/* Upper partner (Gold) */}
            <circle cx="78" cy="54" r="10" fill="#D7B16D" fillOpacity="0.18" stroke="#D7B16D" strokeWidth="2.3" />
            <path
              d="M88 60C114 62 140 72 168 84"
              stroke="#D7B16D"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path d="M84 66L76 92" stroke="#D7B16D" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M72 78C78 72 86 68 92 66" stroke="#E45B70" strokeWidth="2" strokeLinecap="round" />
          </>
        );
      case 'cowgirl':
        return (
          <>
            <path d="M36 102H184" stroke="#F7EDEF" strokeOpacity="0.32" strokeWidth="2" strokeLinecap="round" />
            {/* Reclined partner (Gold) */}
            <circle cx="64" cy="86" r="10" fill="#D7B16D" fillOpacity="0.18" stroke="#D7B16D" strokeWidth="2.3" />
            <path
              d="M74 92C106 94 140 94 168 88"
              stroke="#D7B16D"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path d="M84 90C96 82 108 78 118 78" stroke="#D7B16D" strokeWidth="2" strokeLinecap="round" />
            {/* Upper seated partner (Rose) */}
            <circle cx="114" cy="36" r="10" fill="#E45B70" fillOpacity="0.22" stroke="#E45B70" strokeWidth="2.3" />
            <path
              d="M112 48C104 64 102 80 112 92C126 92 134 78 122 58Z"
              fill="#E45B70"
              fillOpacity="0.16"
              stroke="#E45B70"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
            <path d="M106 60L84 78" stroke="#E45B70" strokeWidth="2.1" strokeLinecap="round" />
          </>
        );
      case 'edge':
        return (
          <>
            {/* Bed edge */}
            <path d="M32 88H126V116" stroke="#F7EDEF" strokeOpacity="0.4" strokeWidth="2.2" strokeLinecap="round" />
            <rect x="34" y="90" width="90" height="24" fill="#F7EDEF" fillOpacity="0.04" />
            {/* Reclined partner (Rose) */}
            <circle cx="60" cy="72" r="9.5" fill="#E45B70" fillOpacity="0.2" stroke="#E45B70" strokeWidth="2.3" />
            <path
              d="M70 78C94 80 114 80 124 88L128 110"
              stroke="#E45B70"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path d="M102 80C114 72 126 72 136 78" stroke="#E45B70" strokeWidth="2" strokeLinecap="round" />
            {/* Standing partner (Gold) */}
            <circle cx="146" cy="40" r="10" fill="#D7B16D" fillOpacity="0.18" stroke="#D7B16D" strokeWidth="2.3" />
            <path
              d="M144 52C138 68 136 88 144 114"
              stroke="#D7B16D"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path d="M138 62C126 68 116 74 108 78" stroke="#D7B16D" strokeWidth="2.1" strokeLinecap="round" />
          </>
        );
      case 'side':
        return (
          <>
            <path d="M38 102H182" stroke="#F7EDEF" strokeOpacity="0.3" strokeWidth="2" strokeLinecap="round" />
            <circle cx="68" cy="60" r="10" fill="#E45B70" fillOpacity="0.2" stroke="#E45B70" strokeWidth="2.3" />
            <circle cx="152" cy="60" r="10" fill="#D7B16D" fillOpacity="0.18" stroke="#D7B16D" strokeWidth="2.3" />
            <path
              d="M76 70C96 74 118 84 146 92C128 96 104 94 82 86"
              fill="#E45B70"
              fillOpacity="0.14"
              stroke="#E45B70"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
            <path
              d="M144 70C124 74 102 84 74 92C92 96 116 94 138 86"
              fill="#D7B16D"
              fillOpacity="0.12"
              stroke="#D7B16D"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
          </>
        );
      case 'doggy':
        return (
          <>
            <path d="M34 106H184" stroke="#F7EDEF" strokeOpacity="0.32" strokeWidth="2" strokeLinecap="round" />
            {/* Partner A kneeling (Rose) */}
            <circle cx="62" cy="64" r="9.5" fill="#E45B70" fillOpacity="0.2" stroke="#E45B70" strokeWidth="2.3" />
            <path d="M62 75L54 104" stroke="#E45B70" strokeWidth="2.2" strokeLinecap="round" />
            <path
              d="M68 74C88 68 108 70 124 80L116 104H96"
              fill="#E45B70"
              fillOpacity="0.14"
              stroke="#E45B70"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
            {/* Partner B behind (Gold) */}
            <circle cx="138" cy="48" r="10" fill="#D7B16D" fillOpacity="0.18" stroke="#D7B16D" strokeWidth="2.3" />
            <path
              d="M136 60C128 74 124 88 134 106"
              stroke="#D7B16D"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path d="M130 66C118 70 110 74 102 74" stroke="#D7B16D" strokeWidth="2.1" strokeLinecap="round" />
          </>
        );
      case 'reverse':
        return (
          <>
            <path d="M36 102H184" stroke="#F7EDEF" strokeOpacity="0.32" strokeWidth="2" strokeLinecap="round" />
            <circle cx="62" cy="88" r="10" fill="#D7B16D" fillOpacity="0.18" stroke="#D7B16D" strokeWidth="2.3" />
            <path d="M72 94C104 94 138 94 166 90" stroke="#D7B16D" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M84 92C96 86 108 82 118 82" stroke="#D7B16D" strokeWidth="2" strokeLinecap="round" />
            <circle cx="122" cy="36" r="10" fill="#E45B70" fillOpacity="0.22" stroke="#E45B70" strokeWidth="2.3" />
            <path
              d="M120 48C128 64 130 82 116 92C102 90 98 76 112 60Z"
              fill="#E45B70"
              fillOpacity="0.16"
              stroke="#E45B70"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
            <path d="M126 60L148 78" stroke="#E45B70" strokeWidth="2.1" strokeLinecap="round" />
          </>
        );
      case 'chair':
        return (
          <>
            {/* Chair frame */}
            <path d="M68 46V92H128V114" stroke="#F7EDEF" strokeOpacity="0.4" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M72 92V114" stroke="#F7EDEF" strokeOpacity="0.3" strokeWidth="2" strokeLinecap="round" />
            {/* Seated partner (Gold) */}
            <circle cx="88" cy="44" r="9.5" fill="#D7B16D" fillOpacity="0.18" stroke="#D7B16D" strokeWidth="2.3" />
            <path d="M88 56V88H120V112" stroke="#D7B16D" strokeWidth="2.4" strokeLinecap="round" />
            {/* Lap partner (Rose) */}
            <circle cx="118" cy="40" r="9.5" fill="#E45B70" fillOpacity="0.22" stroke="#E45B70" strokeWidth="2.3" />
            <path
              d="M116 52C104 64 98 78 104 88L128 96"
              fill="#E45B70"
              fillOpacity="0.15"
              stroke="#E45B70"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
            <path d="M112 58C102 58 96 54 92 50" stroke="#E45B70" strokeWidth="2" strokeLinecap="round" />
          </>
        );
      case 'bridge':
        return (
          <>
            <path d="M34 106H184" stroke="#F7EDEF" strokeOpacity="0.32" strokeWidth="2" strokeLinecap="round" />
            {/* Arched partner (Rose) */}
            <circle cx="58" cy="84" r="9.5" fill="#E45B70" fillOpacity="0.2" stroke="#E45B70" strokeWidth="2.3" />
            <path
              d="M68 88C88 64 118 64 138 96"
              fill="#E45B70"
              fillOpacity="0.14"
              stroke="#E45B70"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            {/* Kneeling partner (Gold) */}
            <circle cx="146" cy="48" r="10" fill="#D7B16D" fillOpacity="0.18" stroke="#D7B16D" strokeWidth="2.3" />
            <path d="M142 60C132 74 126 88 134 106" stroke="#D7B16D" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M136 68C124 72 114 74 106 72" stroke="#D7B16D" strokeWidth="2.1" strokeLinecap="round" />
          </>
        );
      case 'standing':
        return (
          <>
            {/* Wall */}
            <path d="M158 22V116" stroke="#F7EDEF" strokeOpacity="0.38" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M40 116H178" stroke="#F7EDEF" strokeOpacity="0.28" strokeWidth="2" strokeLinecap="round" />
            {/* Against wall (Rose) */}
            <circle cx="136" cy="36" r="9.5" fill="#E45B70" fillOpacity="0.22" stroke="#E45B70" strokeWidth="2.3" />
            <path
              d="M136 48C140 68 136 90 138 114"
              fill="#E45B70"
              fillOpacity="0.14"
              stroke="#E45B70"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path d="M134 84C122 86 112 84 104 76" stroke="#E45B70" strokeWidth="2.1" strokeLinecap="round" />
            {/* Lifting/supporting partner (Gold) */}
            <circle cx="96" cy="34" r="10" fill="#D7B16D" fillOpacity="0.18" stroke="#D7B16D" strokeWidth="2.3" />
            <path
              d="M98 46C106 66 106 90 98 114"
              fill="#D7B16D"
              fillOpacity="0.14"
              stroke="#D7B16D"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path d="M104 62C116 68 126 70 136 68" stroke="#D7B16D" strokeWidth="2.1" strokeLinecap="round" />
          </>
        );
      case 'embrace':
      default:
        return (
          <>
            <path d="M48 108H172" stroke="#F7EDEF" strokeOpacity="0.3" strokeWidth="2" strokeLinecap="round" />
            <circle cx="96" cy="40" r="10" fill="#D7B16D" fillOpacity="0.18" stroke="#D7B16D" strokeWidth="2.3" />
            <circle cx="124" cy="42" r="10" fill="#E45B70" fillOpacity="0.22" stroke="#E45B70" strokeWidth="2.3" />
            <path
              d="M84 106C82 74 94 56 110 56C126 56 138 74 134 106"
              fill="#D7B16D"
              fillOpacity="0.14"
              stroke="#D7B16D"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
            <path
              d="M92 106C96 74 110 60 126 62C138 64 142 80 136 106"
              fill="#E45B70"
              fillOpacity="0.16"
              stroke="#E45B70"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
          </>
        );
    }
  };

  return (
    <div
      className={`relative overflow-hidden rounded-xl bg-gradient-to-br from-[#1C0D12] via-[#131017] to-[#0A090B] border border-[var(--as-border)] flex items-center justify-center ${className}`}
    >
      <svg viewBox="0 0 220 132" className="w-full h-full" fill="none" aria-hidden="true">
        <defs>
          <radialGradient id={`glow-${artType}`} cx="50%" cy="48%" r="54%">
            <stop offset="0%" stopColor="#C32243" stopOpacity="0.28" />
            <stop offset="55%" stopColor="#D7B16D" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#0A090B" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="220" height="132" fill={`url(#glow-${artType})`} />
        <circle cx="110" cy="66" r="54" stroke="#D7B16D" strokeOpacity="0.08" strokeWidth="1" />
        {renderPaths()}
      </svg>
    </div>
  );
};
