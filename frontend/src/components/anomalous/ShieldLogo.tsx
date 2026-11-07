// DEPRECIATED!
// ALL FUNCTIONALITY WAS INTEGRATED INTO:
// src/components/layout and src/components/ui
// CHECK docs/ComponentRegistry.md FOR OVERVIEW
// This file became src/components/ui/BrandLogo.tsx

// The Anomalous shield logo from the Figma design, redrawn as an SVG so it
// stays sharp at any size and needs no image file.
export function ShieldLogo({ size = 80 }: { size?: number }) {
  return (
    <svg width={size} height={size * 1.05} viewBox="0 0 80 84" aria-hidden="true">
      <defs>
        <linearGradient id="an-shield-gradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1cb144" />
          <stop offset="55%" stopColor="#26818f" />
          <stop offset="100%" stopColor="#3a55e6" />
        </linearGradient>
      </defs>
      <path
        d="M6 12 Q6 7 11 6 Q26 3 40 2 Q54 3 69 6 Q74 7 74 12 L74 40 Q74 64 40 82 Q6 64 6 40 Z"
        fill="url(#an-shield-gradient)"
      />
      {/* The gaps that split the shield into four parts */}
      <rect x="37.5" y="0" width="5" height="84" style={{ fill: 'var(--an-bg)' }} />
      <path d="M4 30 Q40 22 76 30" strokeWidth="5" fill="none" style={{ stroke: 'var(--an-bg)' }} />
    </svg>
  )
}
