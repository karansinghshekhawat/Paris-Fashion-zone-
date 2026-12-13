import React from 'react';

interface BrandLogoProps {
  variant?: 'dark' | 'light';
  size?: 'sm' | 'md' | 'lg';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ variant = 'dark', size = 'md' }) => {
  const textColor = variant === 'dark' ? 'text-[#111111]' : 'text-[#FAF7F2]';
  const crestStroke = variant === 'dark' ? '#111111' : '#FAF7F2';
  const goldAccent = '#B68D40';
  const heightClass = size === 'sm' ? 'h-7 w-7' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';
  const textClass =
    size === 'sm'
      ? 'text-base tracking-[0.14em]'
      : size === 'lg'
        ? 'text-2xl tracking-[0.16em]'
        : 'text-lg tracking-[0.15em]';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${heightClass} shrink-0`}
        aria-hidden="true"
      >
        <rect
          x="2"
          y="2"
          width="44"
          height="44"
          rx="10"
          stroke={goldAccent}
          strokeWidth="1.5"
        />
        <rect
          x="6"
          y="6"
          width="36"
          height="36"
          rx="7"
          stroke={crestStroke}
          strokeOpacity="0.22"
          strokeWidth="1"
        />
        <path
          d="M17 34V14H25.5C29.4 14 32 16.3 32 19.8C32 23.3 29.4 25.6 25.5 25.6H20.5"
          stroke={crestStroke}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M23 19.5H31"
          stroke={goldAccent}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="31.5" cy="32.5" r="2" fill={goldAccent} />
      </svg>
      <span className={`font-display font-bold uppercase leading-none ${textClass} ${textColor}`}>
        PARIS <span className="text-[#B68D40]">THE FASHION ZONE</span>
      </span>
    </span>
  );
};
