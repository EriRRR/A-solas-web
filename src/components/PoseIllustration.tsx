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
            <circle cx="96" cy="46" r="11" stroke="#E45B70" strokeWidth="2.2" />
            <circle cx="124" cy="44" r="11" stroke="#D7B16D" strokeWidth="2.2" />
            <path d="M84 95C82 72 95 62 108 62C118 62 126 70 128 96" stroke="#E45B70" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M138 96C140 70 128 58 112 60C98 62 92 75 90 96" stroke="#D7B16D" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M68 106C84 94 136 94 152 106" stroke="#F7EDEF" strokeOpacity="0.4" strokeWidth="2" strokeLinecap="round" />
          </>
        );
      case 'spoon':
        return (
          <>
            <circle cx="66" cy="64" r="10" stroke="#D7B16D" strokeWidth="2.2" />
            <circle cx="88" cy="68" r="10" stroke="#E45B70" strokeWidth="2.2" />
            <path d="M74 74C96 68 124 72 152 84C142 94 114 96 86 92" stroke="#D7B16D" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M96 78C116 74 140 78 164 90C150 98 124 100 100 94" stroke="#E45B70" strokeWidth="2.2" strokeLinecap="round" />
          </>
        );
      case 'missionary':
        return (
          <>
            <circle cx="68" cy="86" r="10" stroke="#E45B70" strokeWidth="2.2" />
            <path d="M78 92C102 92 128 92 158 88" stroke="#E45B70" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="78" cy="58" r="10" stroke="#D7B16D" strokeWidth="2.2" />
            <path d="M88 64C112 66 136 74 162 84" stroke="#D7B16D" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M84 70L80 88" stroke="#D7B16D" strokeWidth="2" strokeLinecap="round" />
          </>
        );
      case 'cowgirl':
        return (
          <>
            <circle cx="68" cy="88" r="10" stroke="#D7B16D" strokeWidth="2.2" />
            <path d="M78 94C106 96 138 96 164 92" stroke="#D7B16D" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="114" cy="40" r="10" stroke="#E45B70" strokeWidth="2.2" />
            <path d="M114 52C110 68 106 82 114 94C126 92 134 80 120 62" stroke="#E45B70" strokeWidth="2.2" strokeLinecap="round" />
          </>
        );
      case 'edge':
        return (
          <>
            <path d="M40 88H124V112" stroke="#F7EDEF" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" />
            <circle cx="62" cy="74" r="9.5" stroke="#E45B70" strokeWidth="2.2" />
            <path d="M72 80C94 82 114 82 124 88L128 108" stroke="#E45B70" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="144" cy="44" r="10" stroke="#D7B16D" strokeWidth="2.2" />
            <path d="M142 56C138 72 136 90 144 112" stroke="#D7B16D" strokeWidth="2.2" strokeLinecap="round" />
          </>
        );
      case 'side':
        return (
          <>
            <circle cx="68" cy="64" r="10" stroke="#E45B70" strokeWidth="2.2" />
            <circle cx="152" cy="64" r="10" stroke="#D7B16D" strokeWidth="2.2" />
            <path d="M76 74C98 78 118 86 144 92" stroke="#E45B70" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M144 74C122 78 102 86 76 92" stroke="#D7B16D" strokeWidth="2.2" strokeLinecap="round" />
          </>
        );
      case 'doggy':
        return (
          <>
            <circle cx="64" cy="68" r="9.5" stroke="#E45B70" strokeWidth="2.2" />
            <path d="M72 76C88 70 108 72 122 80L116 102" stroke="#E45B70" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="136" cy="52" r="10" stroke="#D7B16D" strokeWidth="2.2" />
            <path d="M134 64C128 78 124 90 132 104" stroke="#D7B16D" strokeWidth="2.2" strokeLinecap="round" />
          </>
        );
      case 'reverse':
        return (
          <>
            <circle cx="64" cy="90" r="10" stroke="#D7B16D" strokeWidth="2.2" />
            <path d="M74 96C104 96 136 96 164 92" stroke="#D7B16D" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="118" cy="40" r="10" stroke="#E45B70" strokeWidth="2.2" />
            <path d="M118 52C126 68 128 84 114 94C102 90 98 78 112 64" stroke="#E45B70" strokeWidth="2.2" strokeLinecap="round" />
          </>
        );
      case 'chair':
        return (
          <>
            <path d="M72 54V92H124V112" stroke="#F7EDEF" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" />
            <circle cx="88" cy="48" r="9.5" stroke="#D7B16D" strokeWidth="2.2" />
            <path d="M88 60V88H118V110" stroke="#D7B16D" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="116" cy="44" r="9.5" stroke="#E45B70" strokeWidth="2.2" />
            <path d="M114 56C104 68 98 80 102 90" stroke="#E45B70" strokeWidth="2.2" strokeLinecap="round" />
          </>
        );
      case 'bridge':
        return (
          <>
            <circle cx="62" cy="88" r="9.5" stroke="#E45B70" strokeWidth="2.2" />
            <path d="M72 90C92 70 116 70 136 96" stroke="#E45B70" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="144" cy="52" r="10" stroke="#D7B16D" strokeWidth="2.2" />
            <path d="M140 64C132 78 126 90 132 104" stroke="#D7B16D" strokeWidth="2.2" strokeLinecap="round" />
          </>
        );
      case 'standing':
        return (
          <>
            <path d="M156 26V114" stroke="#F7EDEF" strokeOpacity="0.3" strokeWidth="2" strokeLinecap="round" />
            <circle cx="134" cy="40" r="9.5" stroke="#E45B70" strokeWidth="2.2" />
            <path d="M134 52C136 72 132 92 136 112" stroke="#E45B70" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="96" cy="36" r="10" stroke="#D7B16D" strokeWidth="2.2" />
            <path d="M98 48C106 68 106 90 98 112" stroke="#D7B16D" strokeWidth="2.2" strokeLinecap="round" />
          </>
        );
      case 'embrace':
      default:
        return (
          <>
            <circle cx="98" cy="44" r="10" stroke="#D7B16D" strokeWidth="2.2" />
            <circle cx="122" cy="46" r="10" stroke="#E45B70" strokeWidth="2.2" />
            <path d="M88 104C86 76 96 60 110 60C124 60 134 76 132 104" stroke="#D7B16D" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M94 104C98 76 112 64 126 66C136 68 140 82 136 104" stroke="#E45B70" strokeWidth="2.2" strokeLinecap="round" />
          </>
        );
    }
  };

  return (
    <div className={`relative overflow-hidden rounded-xl bg-[var(--as-elevated)] border border-[var(--as-border)] flex items-center justify-center ${className}`}>
      <svg viewBox="0 0 220 132" className="w-full h-full" fill="none" aria-hidden="true">
        <defs>
          <radialGradient id={`glow-${artType}`} cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor="#C32243" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#0A090B" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="220" height="132" fill={`url(#glow-${artType})`} />
        {renderPaths()}
      </svg>
    </div>
  );
};
