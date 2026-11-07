import { useState, useEffect } from 'react';

// Configuration interface for downstream developers to easily adjust sizing
interface ShieldLogoProps {
  /** The width and height scale of the shield logo in pixels. Defaults to 80. */
  size?: number;
}

/**
 * 1. STATIC GLASS VERSION (ShieldLogo)
 * 
 * An optimized, non-interactive version of the glass shield logo.
 * Completely dependency-free and lightweight for high-performance contexts like sidebars or tables.
 */
export function ShieldLogo({ size = 80 }: ShieldLogoProps) {
  return (
    <div
      aria-label="Glass Shield Logo"
      style={{
        width: size,
        height: size * 1.05,
        display: 'inline-block',
      }}
    >
      <svg 
        width="100%" 
        height="100%" 
        viewBox="0 0 80 84" 
        aria-hidden="true" 
        style={{ overflow: 'visible', display: 'block' }}
      >
        <defs>
          {/* Green-to-blue signature color blend */}
          <linearGradient id="static-shield-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1cb144" />
            <stop offset="50%" stopColor="#26818f" />
            <stop offset="100%" stopColor="#3a55e6" />
          </linearGradient>
          
          {/* Soft shadow to create visual depth and separation from the dark background */}
          <filter id="static-soft-shadow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="8" stdDeviation="6" floodColor="#0c183a" floodOpacity="0.45" />
            <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#3a55e6" floodOpacity="0.2" />
          </filter>
        </defs>

        <g filter="url(#static-soft-shadow)">
          {/* Outer Gray/Frosted Frame */}
          <path 
            d="M6 12 Q6 7 11 6 Q26 3 40 2 Q54 3 69 6 Q74 7 74 12 L74 40 Q74 64 40 82 Q6 64 6 40 Z" 
            fill="#ffffff" 
            fillOpacity="0.04"
            stroke="#ffffff"
            strokeWidth="1.5"
            strokeOpacity="0.15"
          />

          {/* Inner Colorful Crest Body */}
          <path 
            d="M11 15 Q26 11 40 10 Q54 11 69 15 L69 40 Q69 59 40 75 Q11 59 11 40 Z" 
            fill="url(#static-shield-grad)" 
          />

          {/* Glossy light reflection streak across the top rim */}
          <path 
            d="M13 17 Q26 13 40 12 Q54 13 67 17" 
            fill="none" 
            stroke="#ffffff" 
            strokeWidth="1.5" 
            strokeOpacity="0.45" 
            strokeLinecap="round"
          />
        </g>
      </svg>
    </div>
  );
}

/**
 * 2. INTERNAL SHIELD SPIN VERSION (SpinningShieldLogo)
 * 
 * An interactive glassmorphism shield logo. 
 * The outer gray frame stays completely still.
 * The inner core spins infinitely while hovered.
 * When the mouse leaves, it spins back to flat position.
 */
export function SpinningShieldLogo({ size = 80 }: ShieldLogoProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [rotationDegrees, setRotationDegrees] = useState(0);

  useEffect(() => {
    let animationFrameId: number;

    if (isHovered) {
      // While hovered, continuously accumulate degrees to create an ongoing fluid spin loop
      const updateRotation = () => {
        setRotationDegrees((prev) => prev + 2.5); // Tweak this number to change rotation speed
        animationFrameId = requestAnimationFrame(updateRotation);
      };
      animationFrameId = requestAnimationFrame(updateRotation);
    } else {
      // When hover ends, reset to the nearest full horizontal frontal position (multiples of 360)
      // This forces the CSS transform transition engine to smoothly slide back to zero degree alignment
      setRotationDegrees((prev) => {
        const currentLoops = Math.round(prev / 360);
        return currentLoops * 360;
      });
    }

    return () => cancelAnimationFrame(animationFrameId);
  }, [isHovered]);

  return (
    <div
      aria-label="Interactive Spinning Glass Shield Logo"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        width: size,
        height: size * 1.05,
        cursor: 'pointer',
        display: 'inline-block',
        position: 'relative',
      }}
    >
      <svg 
        width="100%" 
        height="100%" 
        viewBox="0 0 80 84" 
        aria-hidden="true" 
        style={{ overflow: 'visible', display: 'block', perspective: '600px' }}
      >
        <defs>
          <linearGradient id="spinning-shield-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1cb144" />
            <stop offset="50%" stopColor="#26818f" />
            <stop offset="100%" stopColor="#3a55e6" />
          </linearGradient>
          
          <filter id="spinning-soft-shadow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="8" stdDeviation="6" floodColor="#0c183a" floodOpacity="0.45" />
            <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#3a55e6" floodOpacity="0.2" />
          </filter>
        </defs>

        <g filter="url(#spinning-soft-shadow)">
          {/* STATIC LAYER */}
          <path 
            d="M6 12 Q6 7 11 6 Q26 3 40 2 Q54 3 69 6 Q74 7 74 12 L74 40 Q74 64 40 82 Q6 64 6 40 Z" 
            fill="#ffffff" 
            fillOpacity="0.04"
            stroke="#ffffff"
            strokeWidth="1.5"
            strokeOpacity="0.15"
          />

          {/* DYNAMIC LAYER */}
          <g 
            style={{ 
              transformStyle: 'preserve-3d',
              transformOrigin: '40px 42px',
              transform: `rotateY(${rotationDegrees}deg)`,
              // Active linear transition during spin (smooth on exit)
              transition: isHovered 
                ? 'none' 
                : 'transform 0.8s cubic-bezier(0.25, 1, 0.5, 1)'
            }}
          >
            {/* Vibrant inner shield core */}
            <path 
              d="M11 15 Q26 11 40 10 Q54 11 69 15 L69 40 Q69 59 40 75 Q11 59 11 40 Z" 
              fill="url(#spinning-shield-grad)" 
            />

            {/* Reflection (light streak) */}
            <path 
              d="M13 17 Q26 13 40 12 Q54 13 67 17" 
              fill="none" 
              stroke="#ffffff" 
              strokeWidth="1.5" 
              strokeOpacity="0.45" 
              strokeLinecap="round"
            />
          </g>
        </g>
      </svg>
    </div>
  );
}
