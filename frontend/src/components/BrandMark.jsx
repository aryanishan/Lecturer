import React from "react";

/**
 * Custom architectural shelf & bookmark monogram — crisp geometric mark
 * in primary ink and signal vermilion without generic gradient/AI motifs.
 */
export default function BrandMark({ size = 28, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="1.5"
        y="1.5"
        width="29"
        height="29"
        rx="7.5"
        fill="var(--brand-badge-bg, #141311)"
        stroke="var(--brand-badge-border, rgba(20,19,17,0.18))"
        strokeWidth="1.5"
      />
      {/* Stacked shelf volumes */}
      <rect x="7" y="8" width="4.5" height="16" rx="1" fill="var(--brand-badge-fg, #F6F4EF)" />
      <rect x="13.5" y="10.5" width="4.5" height="13.5" rx="1" fill="var(--brand-badge-fg, #F6F4EF)" opacity="0.72" />
      {/* Signal vermilion angled volume / bookmark notch */}
      <path
        d="M20 7.5L25 8.8V24H20V7.5Z"
        fill="var(--accent-primary, #E04626)"
      />
    </svg>
  );
}
