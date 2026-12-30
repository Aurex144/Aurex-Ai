import React from 'react';

interface LogoMarkProps {
  size?: number;
  className?: string;
  color?: string;
  animated?: boolean;
}

/**
 * Redesigned AUREX monogram: clean, balanced 64x64 architectural "AX" emblem.
 * Sharp uniform geometry in both Light and Dark themes.
 */
export const LogoMark: React.FC<LogoMarkProps> = ({
  size = 44,
  className = '',
  color = 'currentColor',
  animated = false,
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Sleek outer aperture frame (subtle architectural balance) */}
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="16"
        stroke={color}
        strokeOpacity="0.16"
        strokeWidth="2"
      />
      {/* Left sharp A monogram */}
      <path
        d="M14.5 45 L24 19 L33.5 45"
        stroke={color}
        strokeWidth="4.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={animated ? 'splash-apex' : undefined}
      />
      <path
        d="M19 36.2 H29"
        stroke={color}
        strokeWidth="3.8"
        strokeLinecap="round"
        className={animated ? 'splash-orbit' : undefined}
      />
      {/* Right crisp X monogram with clean negative space */}
      <path
        d="M36 22 L49.5 45"
        stroke={color}
        strokeWidth="4.4"
        strokeLinecap="round"
        className={animated ? 'splash-orbit' : undefined}
      />
      <path
        d="M49.5 22 L36 45"
        stroke={color}
        strokeWidth="4.4"
        strokeLinecap="round"
        className={animated ? 'splash-apex' : undefined}
      />
    </svg>
  );
};
