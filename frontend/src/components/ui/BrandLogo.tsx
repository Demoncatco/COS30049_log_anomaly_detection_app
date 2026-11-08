import { useEffect, useId, useState } from 'react'

interface ShieldLogoProps {
  /** Width of the logo in pixels. Defaults to 80. */
  size?: number
}

// Outline of the Anomalous shield from the Figma design
const SHIELD_PATH = 'M6 12 Q6 7 11 6 Q26 3 40 2 Q54 3 69 6 Q74 7 74 12 L74 40 Q74 64 40 82 Q6 64 6 40 Z'

/**
 * The shield artwork itself: green-to-blue gradient, split into four parts.
 * The gaps are cut out (not painted), so the logo looks right on light and dark backgrounds.
 */
function ShieldArtwork() {
  // Unique ids so several logos on one page don't share the same gradient or cut-out
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const gradientId = `shield-gradient-${uid}`
  const maskId = `shield-gaps-${uid}`

  return (
    <>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1cb144" />
          <stop offset="55%" stopColor="#26818f" />
          <stop offset="100%" stopColor="#3a55e6" />
        </linearGradient>
        <mask id={maskId}>
          <rect width="80" height="84" fill="white" />
          <rect x="37.5" y="0" width="5" height="84" fill="black" />
          <path d="M0 30 Q40 22 80 30" stroke="black" strokeWidth="5" fill="none" />
        </mask>
      </defs>
      <path d={SHIELD_PATH} fill={`url(#${gradientId})`} mask={`url(#${maskId})`} />
    </>
  )
}

/** Static shield logo, for places where movement isn't wanted. */
export function ShieldLogo({ size = 80 }: ShieldLogoProps) {
  return (
    <svg width={size} height={size * 1.05} viewBox="0 0 80 84" role="img" aria-label="Anomalous logo" style={{ display: 'block' }}>
      <ShieldArtwork />
    </svg>
  )
}

/**
 * Shield logo that spins while the mouse is over it, then eases back to face forward.
 * Stays still for people who have turned on "reduce motion" in their system settings.
 */
export function SpinningShieldLogo({ size = 80 }: ShieldLogoProps) {
  const [isHovered, setIsHovered] = useState(false)
  const [rotationDegrees, setRotationDegrees] = useState(0)

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReducedMotion) return

    let frameId = 0
    if (isHovered) {
      // Keep turning a little each frame while hovered
      const spin = () => {
        setRotationDegrees((prev) => prev + 2.5)
        frameId = requestAnimationFrame(spin)
      }
      frameId = requestAnimationFrame(spin)
    } else {
      // Settle on the nearest full turn so it ends facing forward
      setRotationDegrees((prev) => Math.round(prev / 360) * 360)
    }
    return () => cancelAnimationFrame(frameId)
  }, [isHovered])

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{ width: size, height: size * 1.05, display: 'inline-block' }}
    >
      <svg width="100%" height="100%" viewBox="0 0 80 84" role="img" aria-label="Anomalous logo" style={{ display: 'block', overflow: 'visible' }}>
        <g
          style={{
            transformOrigin: '40px 42px',
            transform: `rotateY(${rotationDegrees}deg)`,
            transition: isHovered ? 'none' : 'transform 0.8s cubic-bezier(0.25, 1, 0.5, 1)',
          }}
        >
          <ShieldArtwork />
        </g>
      </svg>
    </div>
  )
}
