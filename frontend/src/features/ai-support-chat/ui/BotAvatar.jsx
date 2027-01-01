import React, { useId } from 'react';

const VARIANT_CLASSES = {
  header: 'w-11 h-11 bg-[#EFF6FF] shadow-sm',
  message: 'w-9 h-9 bg-[#0E55E5]',
  bubble: 'w-11 h-11 bg-[#EFF6FF]',
};

/**
 * Cute 3D-styled robot avatar with white head, glowing cyan/blue smiling eyes,
 * and blue headphones. Supports header, message, and floating bubble variants.
 */
export default function BotAvatar({ variant = 'header', className = '' }) {
  const uid = useId().replace(/:/g, '');
  const containerClass = VARIANT_CLASSES[variant] || VARIANT_CLASSES.header;

  return (
    <div
      className={`rounded-full flex items-center justify-center shrink-0 overflow-hidden select-none ${containerClass} ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="w-[82%] h-[82%]" fill="none">
        <defs>
          <radialGradient id={`${uid}-head`} cx="35%" cy="28%" r="70%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="68%" stopColor="#F1F5F9" />
            <stop offset="100%" stopColor="#CBD5E1" />
          </radialGradient>
          <linearGradient id={`${uid}-visor`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0F172A" />
            <stop offset="100%" stopColor="#1E293B" />
          </linearGradient>
          <linearGradient id={`${uid}-phone`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#3B82F6" />
            <stop offset="100%" stopColor="#0E55E5" />
          </linearGradient>
          <filter id={`${uid}-glow`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="1.4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Top headphone band */}
        <path
          d="M15 31C15 20.5 22.6 13 32 13C41.4 13 49 20.5 49 31"
          stroke={`url(#${uid}-phone)`}
          strokeWidth="4.5"
          strokeLinecap="round"
        />

        {/* Left & right ear cups */}
        <rect x="8.5" y="26" width="8" height="14" rx="4" fill={`url(#${uid}-phone)`} />
        <rect x="47.5" y="26" width="8" height="14" rx="4" fill={`url(#${uid}-phone)`} />
        <rect x="10.5" y="29" width="2" height="8" rx="1" fill="#93C5FD" opacity="0.7" />
        <rect x="51.5" y="29" width="2" height="8" rx="1" fill="#93C5FD" opacity="0.7" />

        {/* 3D White rounded robot head */}
        <rect
          x="14"
          y="17"
          width="36"
          height="32"
          rx="15"
          fill={`url(#${uid}-head)`}
          stroke="#E2E8F0"
          strokeWidth="1"
        />

        {/* Subtle glossy top highlight */}
        <ellipse cx="27" cy="21.5" rx="8" ry="2.2" fill="#FFFFFF" opacity="0.85" />

        {/* Dark face visor */}
        <rect x="19" y="25" width="26" height="16" rx="8" fill={`url(#${uid}-visor)`} />

        {/* Glowing smiling cyan/blue eyes */}
        <g filter={`url(#${uid}-glow)`}>
          <path
            d="M23.5 33.2C24.3 31.2 26.9 31.2 27.7 33.2"
            stroke="#38BDF8"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M36.3 33.2C37.1 31.2 39.7 31.2 40.5 33.2"
            stroke="#38BDF8"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          {/* Cute glowing smile */}
          <path
            d="M29 36.8C30.3 38.2 33.7 38.2 35 36.8"
            stroke="#60A5FA"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </g>

        {/* Chin / neck base */}
        <rect x="26" y="49.5" width="12" height="4" rx="2" fill="#94A3B8" opacity="0.65" />
      </svg>
    </div>
  );
}
