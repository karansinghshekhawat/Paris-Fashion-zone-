import React, { useState } from 'react';
import type { GarmentType, ProductColorVariant } from '../types.ts';

interface GarmentVisualProps {
  name: string;
  garmentType: GarmentType;
  color: ProductColorVariant;
  className?: string;
}

function adjustHex(hex: string, amount: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.min(255, Math.max(0, ((num >> 16) & 0xff) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0xff) + amount));
  const b = Math.min(255, Math.max(0, (num & 0xff) + amount));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function isLightColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const num = parseInt(clean, 16);
  const r = (num >> 16) & 0xff;
  const g = (num >> 8) & 0xff;
  const b = num & 0xff;
  return 0.299 * r + 0.587 * g + 0.114 * b > 175;
}

export const GarmentVisual: React.FC<GarmentVisualProps> = ({
  name,
  garmentType,
  color,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (color.imageUrl && !imgFailed) {
    return (
      <div className={`relative w-full h-full overflow-hidden bg-[#EFE6D5]/60 ${className}`}>
        <img
          src={color.imageUrl}
          alt={`${name} — ${color.name}`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  const base = color.hex || '#1C1C1E';
  const light = adjustHex(base, 26);
  const dark = adjustHex(base, -26);
  const stitch = isLightColor(base) ? 'rgba(17,17,17,0.18)' : 'rgba(212,175,55,0.45)';
  const gradId = `g-${garmentType}-${base.replace('#', '')}`;

  return (
    <div
      className={`relative w-full h-full flex items-center justify-center overflow-hidden bg-gradient-to-br from-[#F4EFE4] via-[#EAE2D3] to-[#DFD4BE] ${className}`}
      aria-label={`${name} in ${color.name}`}
    >
      {/* Subtle studio stone pedestal shadow */}
      <div className="absolute inset-x-8 bottom-5 h-5 rounded-full bg-black/12 blur-md pointer-events-none" />
      <svg
        viewBox="0 0 240 240"
        className="w-4/5 h-4/5 drop-shadow-[0_14px_22px_rgba(17,17,17,0.18)] transition-transform duration-300 group-hover:scale-[1.03]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={gradId} x1="40" y1="20" x2="200" y2="220" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={light} />
            <stop offset="55%" stopColor={base} />
            <stop offset="100%" stopColor={dark} />
          </linearGradient>
        </defs>

        {garmentType === 'tshirt' && (
          <g>
            <path
              d="M84 36C96 48 144 48 156 36L196 58L216 96L182 112L170 88V204H70V88L58 112L24 96L44 58L84 36Z"
              fill={`url(#${gradId})`}
              stroke={stitch}
              strokeWidth="1.5"
            />
            <path d="M84 36C96 54 144 54 156 36" stroke={stitch} strokeWidth="2.5" strokeLinecap="round" />
            <path d="M70 194H170" stroke={stitch} strokeWidth="1" strokeDasharray="3 3" />
          </g>
        )}

        {garmentType === 'shirt' && (
          <g>
            <path
              d="M88 32H152L194 56L212 146L184 154L172 94V206H68V94L56 154L28 146L46 56L88 32Z"
              fill={`url(#${gradId})`}
              stroke={stitch}
              strokeWidth="1.5"
            />
            <path d="M90 32L120 56L150 32" fill={light} stroke={stitch} strokeWidth="1.5" />
            <line x1="120" y1="56" x2="120" y2="204" stroke={stitch} strokeWidth="1.4" />
            {[74, 98, 122, 146, 170].map((y) => (
              <circle key={y} cx="120" cy={y} r="2.2" fill="#C6A15B" />
            ))}
          </g>
        )}

        {garmentType === 'hoodie' && (
          <g>
            <path
              d="M78 44C78 24 162 24 162 44L198 62L214 154L184 162L172 98V204H68V98L56 162L26 154L42 62L78 44Z"
              fill={`url(#${gradId})`}
              stroke={stitch}
              strokeWidth="1.5"
            />
            <path d="M84 44C96 64 144 64 156 44C148 24 92 24 84 44Z" fill={dark} stroke={stitch} strokeWidth="1.5" />
            <line x1="108" y1="58" x2="108" y2="96" stroke="#D4AF37" strokeWidth="2" strokeLinecap="round" />
            <line x1="132" y1="58" x2="132" y2="96" stroke="#D4AF37" strokeWidth="2" strokeLinecap="round" />
            <path d="M86 146H154L162 186H78L86 146Z" fill={dark} fillOpacity="0.4" stroke={stitch} strokeWidth="1.2" />
          </g>
        )}

        {garmentType === 'jacket' && (
          <g>
            <path
              d="M84 36H156L198 58L214 156L184 164L172 96V202H68V96L56 164L26 156L42 58L84 36Z"
              fill={`url(#${gradId})`}
              stroke={stitch}
              strokeWidth="1.6"
            />
            <line x1="120" y1="44" x2="120" y2="202" stroke="#D4AF37" strokeWidth="2.8" />
            <rect x="68" y="192" width="104" height="10" rx="2" fill={dark} stroke={stitch} strokeWidth="1" />
            <line x1="80" y1="142" x2="94" y2="168" stroke="#D4AF37" strokeWidth="1.8" strokeLinecap="round" />
            <line x1="160" y1="142" x2="146" y2="168" stroke="#D4AF37" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        )}

        {garmentType === 'blazer' && (
          <g>
            <path
              d="M84 34H156L198 56L214 162L184 168L172 98V208H124L120 120L116 208H68V98L56 168L26 162L42 56L84 34Z"
              fill={`url(#${gradId})`}
              stroke={stitch}
              strokeWidth="1.6"
            />
            <path d="M88 34L120 116L100 108L80 54Z" fill={dark} stroke="#D4AF37" strokeWidth="1.2" />
            <path d="M152 34L120 116L140 108L160 54Z" fill={dark} stroke="#D4AF37" strokeWidth="1.2" />
            <circle cx="120" cy="136" r="3" fill="#D4AF37" />
            <circle cx="120" cy="162" r="3" fill="#D4AF37" />
          </g>
        )}

        {garmentType === 'kurta' && (
          <g>
            <path
              d="M92 32H148L192 54L210 148L182 156L170 94V214H70V94L58 156L30 148L48 54L92 32Z"
              fill={`url(#${gradId})`}
              stroke={stitch}
              strokeWidth="1.5"
            />
            <rect x="96" y="24" width="48" height="12" rx="4" fill={dark} stroke="#D4AF37" strokeWidth="1.8" />
            <rect x="115" y="36" width="10" height="72" rx="3" fill={light} stroke="#D4AF37" strokeWidth="1.3" />
            {[50, 68, 86].map((y) => (
              <circle key={y} cx="120" cy={y} r="2.2" fill="#D4AF37" />
            ))}
          </g>
        )}

        {(garmentType === 'jeans' || garmentType === 'trousers') && (
          <g>
            <path
              d="M72 30H168L178 210H134L120 104L106 210H62L72 30Z"
              fill={`url(#${gradId})`}
              stroke={stitch}
              strokeWidth="1.6"
            />
            <rect x="72" y="30" width="96" height="14" fill={dark} stroke={stitch} strokeWidth="1.2" />
            <line x1="120" y1="44" x2="120" y2="96" stroke="#C6A15B" strokeWidth="1.5" />
            <circle cx="120" cy="37" r="2.6" fill="#D4AF37" />
            {garmentType === 'trousers' && (
              <>
                <line x1="94" y1="48" x2="86" y2="206" stroke={stitch} strokeWidth="1.1" />
                <line x1="146" y1="48" x2="154" y2="206" stroke={stitch} strokeWidth="1.1" />
              </>
            )}
          </g>
        )}

        {garmentType === 'shorts' && (
          <g>
            <path
              d="M66 56H174L188 178H134L120 120L106 178H52L66 56Z"
              fill={`url(#${gradId})`}
              stroke={stitch}
              strokeWidth="1.6"
            />
            <rect x="66" y="56" width="108" height="14" fill={dark} stroke={stitch} strokeWidth="1.2" />
            <circle cx="120" cy="63" r="2.5" fill="#D4AF37" />
            <line x1="120" y1="70" x2="120" y2="112" stroke={stitch} strokeWidth="1.4" />
          </g>
        )}
      </svg>
    </div>
  );
};
