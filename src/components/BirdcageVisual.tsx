import React from 'react';
import type { CageVisualConfig } from '../types/shop';

interface BirdcageVisualProps {
  config: CageVisualConfig;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const BirdcageVisual: React.FC<BirdcageVisualProps> = ({
  config,
  className = '',
  size = 'md',
}) => {
  const {
    shape,
    frameColor,
    barColor,
    tebokColor,
    accentColor,
    motif,
    customText,
    hasPionCrown = true,
  } = config;

  const sizeClass =
    size === 'sm' ? 'w-16 h-16' : size === 'lg' ? 'w-full max-w-[300px] h-auto' : 'w-full h-full';

  const renderBars = (xStart: number, xEnd: number, yTop: number, yBottom: number, count: number) => {
    const lines = [];
    const step = (xEnd - xStart) / (count + 1);
    for (let i = 1; i <= count; i++) {
      const x = xStart + step * i;
      lines.push(
        <line
          key={i}
          x1={x}
          y1={yTop}
          x2={x}
          y2={yBottom}
          stroke={barColor}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      );
    }
    return lines;
  };

  const renderTebokPattern = (y: number, width: number, x: number) => {
    if (motif === 'ukir-naga') {
      return (
        <g opacity="0.85">
          <path
            d={`M ${x + 12} ${y + 16} Q ${x + width * 0.25} ${y + 4}, ${x + width * 0.5} ${y + 16} T ${x + width - 12} ${y + 16}`}
            fill="none"
            stroke={accentColor}
            strokeWidth="2.2"
          />
          <circle cx={x + width * 0.25} cy={y + 14} r="3.5" fill={accentColor} />
          <circle cx={x + width * 0.5} cy={y + 12} r="4.5" fill={accentColor} />
          <circle cx={x + width * 0.75} cy={y + 14} r="3.5" fill={accentColor} />
        </g>
      );
    }
    if (motif === 'batik-parang') {
      return (
        <g opacity="0.75">
          {Array.from({ length: 6 }).map((_, idx) => {
            const px = x + 14 + idx * ((width - 28) / 5);
            return (
              <path
                key={idx}
                d={`M ${px - 6} ${y + 22} Q ${px} ${y + 8}, ${px + 6} ${y + 4}`}
                fill="none"
                stroke={accentColor}
                strokeWidth="2"
                strokeLinecap="round"
              />
            );
          })}
        </g>
      );
    }
    if (motif === 'decal-racing') {
      return (
        <g>
          <polygon
            points={`${x + 10},${y + 24} ${x + 34},${y + 4} ${x + 48},${y + 4} ${x + 24},${y + 24}`}
            fill={accentColor}
            opacity="0.9"
          />
          <polygon
            points={`${x + width - 48},${y + 24} ${x + width - 24},${y + 4} ${x + width - 10},${y + 4} ${x + width - 34},${y + 24}`}
            fill={accentColor}
            opacity="0.9"
          />
        </g>
      );
    }
    return null;
  };

  return (
    <svg
      viewBox="0 0 200 220"
      className={`${sizeClass} ${className}`}
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={`Ilustrasi sangkar burung ${shape}`}
    >
      <defs>
        <radialGradient id={`bgGlow-${shape}`} cx="50%" cy="45%" r="50%">
          <stop offset="0%" stopColor="#FFF7ED" />
          <stop offset="100%" stopColor="#F8FAFC" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Soft studio backdrop */}
      <circle cx="100" cy="115" r="85" fill={`url(#bgGlow-${shape})`} />

      {/* Hanger Hook */}
      <path
        d="M 100 10 C 100 3, 110 3, 110 10 C 110 16, 100 18, 100 24"
        fill="none"
        stroke={accentColor}
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      {hasPionCrown && (
        <g>
          <polygon points="92,32 100,20 108,32" fill={accentColor} />
          <circle cx="100" cy="21" r="2.5" fill="#FFF" opacity="0.7" />
        </g>
      )}

      {/* Perch & Bird Silhouette inside */}
      <line x1="65" y1="138" x2="135" y2="138" stroke="#8B5A2B" strokeWidth="3.5" strokeLinecap="round" />
      <g opacity="0.22" fill="#1E293B">
        <ellipse cx="100" cy="126" rx="11" ry="8" />
        <circle cx="108" cy="117" r="5.5" />
        <polygon points="113,116 119,118 113,120" />
        <path d="M 90 128 L 76 136 L 84 138 Z" />
      </g>

      {/* SHAPE: MURAI (Bulat Dome) */}
      {shape === 'murai' && (
        <g>
          {/* Dome Roof */}
          <path
            d="M 38 72 C 38 35, 162 35, 162 72"
            fill="none"
            stroke={frameColor}
            strokeWidth="5"
          />
          <path
            d="M 48 72 C 48 44, 152 44, 152 72"
            fill="none"
            stroke={barColor}
            strokeWidth="1.5"
          />
          {/* Body Bars */}
          {renderBars(38, 162, 72, 164, 13)}
          {/* Horizontal Rings */}
          <rect x="36" y="70" width="128" height="6" rx="3" fill={frameColor} />
          <rect x="36" y="114" width="128" height="4.5" rx="2" fill={frameColor} />
          <rect x="34" y="160" width="132" height="7" rx="3" fill={frameColor} />
          {/* Tebok Base */}
          <path
            d="M 36 167 L 164 167 L 154 196 C 154 200, 46 200, 46 196 Z"
            fill={tebokColor}
            stroke={frameColor}
            strokeWidth="2.5"
          />
          {renderTebokPattern(169, 120, 40)}
          {/* Kaki Tebok */}
          <rect x="52" y="196" width="10" height="8" rx="2" fill={frameColor} />
          <rect x="138" y="196" width="10" height="8" rx="2" fill={frameColor} />
        </g>
      )}

      {/* SHAPE: KOTAK (Kacer / Cucak Ijo) */}
      {shape === 'kotak' && (
        <g>
          {/* Top Crown Frame */}
          <rect x="44" y="34" width="112" height="10" rx="3" fill={frameColor} />
          <rect x="54" y="28" width="92" height="6" rx="2" fill={accentColor} />
          {/* Corner Pillars */}
          <rect x="44" y="44" width="7" height="122" fill={frameColor} />
          <rect x="149" y="44" width="7" height="122" fill={frameColor} />
          {/* Bars */}
          {renderBars(51, 149, 44, 166, 11)}
          {/* Mid Rib */}
          <rect x="44" y="104" width="112" height="5" fill={frameColor} />
          {/* Base / Laci */}
          <rect x="40" y="164" width="120" height="32" rx="4" fill={tebokColor} stroke={frameColor} strokeWidth="2.5" />
          {renderTebokPattern(167, 114, 43)}
          {/* Feet */}
          <rect x="46" y="196" width="10" height="8" rx="2" fill={frameColor} />
          <rect x="144" y="196" width="10" height="8" rx="2" fill={frameColor} />
        </g>
      )}

      {/* SHAPE: KAPSUL (Lovebird / Pleci) */}
      {shape === 'kapsul' && (
        <g>
          {/* Tall Capsule Arch */}
          <path
            d="M 52 84 C 52 30, 148 30, 148 84"
            fill="none"
            stroke={frameColor}
            strokeWidth="4.5"
          />
          {renderBars(52, 148, 60, 164, 11)}
          <rect x="50" y="82" width="100" height="5" rx="2.5" fill={frameColor} />
          <rect x="50" y="124" width="100" height="4" rx="2" fill={frameColor} />
          <rect x="48" y="162" width="104" height="6" rx="3" fill={frameColor} />
          {/* Tebok Lovebird */}
          <path
            d="M 50 168 L 150 168 L 142 197 C 142 201, 58 201, 58 197 Z"
            fill={tebokColor}
            stroke={frameColor}
            strokeWidth="2.5"
          />
          {renderTebokPattern(170, 96, 52)}
        </g>
      )}

      {/* SHAPE: MAHKOTA (Perkutut Kubah) */}
      {shape === 'mahkota' && (
        <g>
          {/* Kubah / Dome */}
          <path
            d="M 46 92 C 46 34, 100 28, 100 28 C 100 28, 154 34, 154 92"
            fill="none"
            stroke={frameColor}
            strokeWidth="5"
          />
          <path
            d="M 58 92 C 58 48, 142 48, 142 92"
            fill="none"
            stroke={accentColor}
            strokeWidth="2"
          />
          {renderBars(46, 154, 84, 164, 12)}
          <rect x="44" y="88" width="112" height="6" rx="3" fill={frameColor} />
          <rect x="44" y="162" width="112" height="6" rx="3" fill={frameColor} />
          {/* Tebok Perkutut */}
          <path
            d="M 46 168 L 154 168 L 144 196 C 144 200, 56 200, 56 196 Z"
            fill={tebokColor}
            stroke={frameColor}
            strokeWidth="2.5"
          />
          {renderTebokPattern(170, 104, 48)}
        </g>
      )}

      {/* Optional Custom Engraved / Decal Name */}
      {customText && customText.trim() !== '' && (
        <g>
          <rect
            x="62"
            y="175"
            width="76"
            height="16"
            rx="4"
            fill="#0F172A"
            fillOpacity="0.72"
            stroke={accentColor}
            strokeWidth="1"
          />
          <text
            x="100"
            y="186"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="9"
            fontWeight="700"
            letterSpacing="1"
          >
            {customText.slice(0, 12).toUpperCase()}
          </text>
        </g>
      )}
    </svg>
  );
};
