"use client";

import type { CSSProperties } from "react";

type Props = {
  label: string;
  size?: number;
  color?: string;
  rim?: string;
  className?: string;
  style?: CSSProperties;
  /** When provided, replaces the central label with custom children (e.g. an icon). */
  children?: React.ReactNode;
};

/**
 * A small SVG "sealing-wax" disc. Two concentric stamps with a roughened edge
 * give the seal a hand-pressed feel; we keep filters cheap so it renders
 * inline next to room codes, roster avatars, and primary CTAs without paying
 * for raster decompression.
 */
export function WaxSeal({
  label,
  size = 56,
  color = "var(--wax-red)",
  rim = "rgba(40, 12, 12, 0.65)",
  className,
  style,
  children,
}: Props) {
  const r = 28;
  const cx = 32;
  const cy = 32;
  const ringR = 22;
  return (
    <span
      className={className}
      style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: size, height: size, ...style }}
      aria-hidden={children ? undefined : "true"}
    >
      <svg
        viewBox="0 0 64 64"
        width={size}
        height={size}
        role={children ? undefined : "img"}
        aria-label={children ? undefined : label}
      >
        <defs>
          <radialGradient id="wax-grad" cx="40%" cy="38%" r="62%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.32)" />
            <stop offset="55%" stopColor="rgba(255,255,255,0)" />
          </radialGradient>
          <radialGradient id="wax-shadow" cx="60%" cy="65%" r="65%">
            <stop offset="0%" stopColor="rgba(0,0,0,0)" />
            <stop offset="100%" stopColor="rgba(20,5,5,0.45)" />
          </radialGradient>
        </defs>
        {/* Outer wax blob (rough edge) */}
        <circle cx={cx} cy={cy} r={r} fill={color} stroke={rim} strokeWidth={1.3} />
        {/* Drip / shadow */}
        <circle cx={cx} cy={cy} r={r} fill="url(#wax-shadow)" />
        {/* Inner stamped ring */}
        <circle cx={cx} cy={cy} r={ringR} fill="none" stroke={rim} strokeWidth={1.1} strokeDasharray="2 3" />
        {/* Highlight */}
        <ellipse cx={cx - 6} cy={cy - 8} rx={10} ry={4.5} fill="url(#wax-grad)" />
        {/* Central label or custom node */}
        {children ? null : (
          <text
            x={cx}
            y={cy + 4}
            textAnchor="middle"
            fontFamily='"IM Fell English SC", "EB Garamond", Georgia, serif'
            fontSize={label.length > 2 ? 13 : 18}
            fontWeight={600}
            fill="rgba(255, 246, 220, 0.95)"
            stroke="rgba(40, 12, 12, 0.45)"
            strokeWidth={0.5}
          >
            {label.slice(0, 4)}
          </text>
        )}
      </svg>
      {children ? <span className="absolute" aria-hidden>{children}</span> : null}
    </span>
  );
}
