import React from 'react';

interface LogoMarkProps {
  size?: number;
  className?: string;
  color?: string;
  animated?: boolean;
}

/**
 * Current AUREX brand mark: minimal geometric "A X" monogram.
 * Designed to render crisply in both dark-white monochrome (Splash, Voice Call)
 * and adaptive theme foreground colors.
 */
export const LogoMark: React.FC<LogoMarkProps> = ({
  size = 56,
  className = '',
  color = 'currentColor',
  animated = false,
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Geometric A */}
      <path
        d="M12 54 L33 10 L54 54"
        stroke={color}
        strokeWidth="7.5"
        strokeLinecap="square"
        strokeLinejoin="miter"
        className={animated ? 'splash-apex' : undefined}
      />
      <path
        d="M21.5 39 L44.5 39"
        stroke={color}
        strokeWidth="6.5"
        strokeLinecap="square"
        className={animated ? 'splash-orbit' : undefined}
      />

      {/* Minimal center separator hairline */}
      <line
        x1="60"
        y1="14"
        x2="60"
        y2="50"
        stroke={color}
        strokeOpacity="0.22"
        strokeWidth="2"
      />

      {/* Geometric X */}
      <path
        d="M70 10 L108 54"
        stroke={color}
        strokeWidth="7.5"
        strokeLinecap="square"
        className={animated ? 'splash-orbit' : undefined}
      />
      <path
        d="M108 10 L70 54"
        stroke={color}
        strokeWidth="7.5"
        strokeLinecap="square"
        className={animated ? 'splash-apex' : undefined}
      />
    </svg>
  );
};
