import React, { useEffect, useId, useState } from 'react';

export type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'error' | 'disconnected';
export type OrbAccent = 'turquoise' | 'cyan' | 'emerald' | 'violet';
export type OrbSize = 'sm' | 'md' | 'lg';
export type OrbMotion = 'full' | 'calm';

interface SultiOrbProps {
  state: OrbState;
  accent?: OrbAccent;
  /** Concrete hex color from the Wearable Control Center. Takes priority over `accent`. */
  accentColor?: string;
  size?: OrbSize;
  motion?: OrbMotion;
  onClick?: () => void;
  ariaLabel?: string;
  className?: string;
}

const ACCENT_STYLES: Record<OrbAccent, { color: string }> = {
  turquoise: { color: '#14b8a6' },
  cyan: { color: '#22d3ee' },
  emerald: { color: '#34d399' },
  violet: { color: '#a78bfa' },
};

const SIZE_CLASSES: Record<OrbSize, string> = {
  sm: 'w-11 h-11 min-[260px]:w-14 min-[260px]:h-14',
  md: 'w-14 h-14 min-[260px]:w-20 min-[260px]:h-20',
  lg: 'w-20 h-20 min-[260px]:w-28 min-[260px]:h-28',
};

export const SultiOrb: React.FC<SultiOrbProps> = ({
  state,
  accent = 'turquoise',
  accentColor,
  size = 'md',
  motion = 'full',
  onClick,
  ariaLabel,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const [pageHidden, setPageHidden] = useState(
    typeof document !== 'undefined' ? document.hidden : false
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncVisibility = () => setPageHidden(document.hidden);
    document.addEventListener('visibilitychange', syncVisibility);
    return () => document.removeEventListener('visibilitychange', syncVisibility);
  }, []);

  const baseColor = ACCENT_STYLES[accent]?.color || ACCENT_STYLES.turquoise.color;
  const color = accentColor && /^#[0-9a-f]{3,8}$/i.test(accentColor) ? accentColor : baseColor;
  const stateColor = state === 'error' ? '#fb7185' : state === 'disconnected' ? '#78716c' : color;
  const paused = pageHidden || motion === 'calm';

  const style = {
    '--orb-color': stateColor,
    '--orb-color-soft': `${stateColor}44`,
    '--orb-color-glow': `${stateColor}77`,
    borderColor: state === 'disconnected' ? 'rgba(120,113,108,0.55)' : `${stateColor}aa`,
    boxShadow:
      state === 'disconnected'
        ? 'inset 0 0 24px rgba(0,0,0,0.55)'
        : `0 0 18px var(--orb-color-glow), inset 0 0 26px rgba(3,15,24,0.9)`,
  } as React.CSSProperties;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel || `SultiAI Orb (${state})`}
      data-state={state}
      data-motion={motion}
      className={`sulti-orb relative ${SIZE_CLASSES[size]} shrink-0 rounded-full border-2 bg-[#04141e] flex items-center justify-center transition-transform duration-300 active:scale-95 cursor-pointer select-none overflow-visible ${paused ? 'sulti-orb-paused' : ''} ${className}`}
      style={style}
    >
      <span aria-hidden className="sulti-orb-aura" />
      <span aria-hidden className="sulti-orb-shell" />
      <span aria-hidden className="sulti-orb-ring" />

      {state === 'thinking' && <span aria-hidden className="sulti-orb-thinking-ring" />}
      {state === 'listening' && <span aria-hidden className="sulti-orb-listening-ring" />}

      {(state === 'listening' || state === 'thinking' || state === 'speaking') && (
        <span aria-hidden className="sulti-orb-particles">
          <i style={{ animationDelay: '0s' }} />
          <i style={{ animationDelay: '0.45s' }} />
          <i style={{ animationDelay: '0.9s' }} />
          <i style={{ animationDelay: '1.35s' }} />
          <i style={{ animationDelay: '1.8s' }} />
        </span>
      )}

      <svg viewBox="0 0 100 100" className="relative z-10 w-[78%] h-[78%]" aria-hidden>
        <defs>
          <radialGradient id={`${uid}-iris`} cx="50%" cy="38%" r="65%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.96" />
            <stop offset="30%" stopColor={stateColor} />
            <stop offset="100%" stopColor="#053b3b" />
          </radialGradient>
          <radialGradient id={`${uid}-white`} cx="50%" cy="35%" r="80%">
            <stop offset="0%" stopColor="#f2fffd" />
            <stop offset="100%" stopColor="#b8f7ed" />
          </radialGradient>
          <filter id={`${uid}-soft-glow`} x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="1.6" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Cheek warmth */}
        <ellipse cx="25" cy="60" rx="8" ry="4" fill={stateColor} opacity="0.16" />
        <ellipse cx="75" cy="60" rx="8" ry="4" fill={stateColor} opacity="0.16" />

        {state === 'error' ? (
          <>
            <path
              d="M20 38 L36 47 M36 38 L20 47"
              fill="none"
              stroke="#fb7185"
              strokeWidth="4.4"
              strokeLinecap="round"
            />
            <path
              d="M64 38 L80 47 M80 38 L64 47"
              fill="none"
              stroke="#fb7185"
              strokeWidth="4.4"
              strokeLinecap="round"
            />
            <path
              d="M35 74 Q50 62 65 74"
              fill="none"
              stroke="#fb7185"
              strokeWidth="4"
              strokeLinecap="round"
            />
          </>
        ) : state === 'disconnected' ? (
          <>
            <path
              d="M18 43 Q29 36 40 43"
              fill="none"
              stroke="#a8a29e"
              strokeWidth="3.4"
              strokeLinecap="round"
            />
            <path
              d="M60 43 Q71 36 82 43"
              fill="none"
              stroke="#a8a29e"
              strokeWidth="3.4"
              strokeLinecap="round"
            />
            <path
              d="M38 70 H62"
              fill="none"
              stroke="#a8a29e"
              strokeWidth="3.4"
              strokeLinecap="round"
            />
          </>
        ) : (
          <>
            {/* Arch brows keep the face expressive without looking like a generic smiley. */}
            <path
              d={state === 'thinking' ? 'M20 32 Q30 25 41 31' : 'M19 33 Q30 26 42 33'}
              fill="none"
              stroke={stateColor}
              strokeWidth="2.8"
              strokeLinecap="round"
              opacity="0.75"
            />
            <path
              d={state === 'thinking' ? 'M59 31 Q70 25 81 32' : 'M58 33 Q70 26 81 33'}
              fill="none"
              stroke={stateColor}
              strokeWidth="2.8"
              strokeLinecap="round"
              opacity="0.75"
            />

            <g className="sulti-orb-eye-blink">
              {/* Almond-shaped eyes with a luminous iris. */}
              <path d="M17 44 Q28 32 41 44 Q29 54 17 44 Z" fill={`url(#${uid}-white)`} />
              <path d="M59 44 Q72 32 83 44 Q71 54 59 44 Z" fill={`url(#${uid}-white)`} />
              <path
                d="M17 44 Q28 32 41 44"
                fill="none"
                stroke="#04413f"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <path
                d="M59 44 Q72 32 83 44"
                fill="none"
                stroke="#04413f"
                strokeWidth="2.4"
                strokeLinecap="round"
              />

              <g transform={state === 'thinking' ? 'translate(3 -3)' : undefined}>
                <circle
                  cx="30"
                  cy="43"
                  r={state === 'listening' ? 6.8 : 6.1}
                  fill={`url(#${uid}-iris)`}
                />
                <circle
                  cx="70"
                  cy="43"
                  r={state === 'listening' ? 6.8 : 6.1}
                  fill={`url(#${uid}-iris)`}
                />
                <circle cx="30" cy="43" r="3.1" fill="#031f24" />
                <circle cx="70" cy="43" r="3.1" fill="#031f24" />
                <circle cx="32" cy="40.6" r="1.7" fill="#ffffff" opacity="0.95" />
                <circle cx="72" cy="40.6" r="1.7" fill="#ffffff" opacity="0.95" />
              </g>

              <path
                d="M18 44 Q28 37 40 44"
                fill="none"
                stroke="#021b20"
                strokeWidth="1.4"
                opacity="0.55"
              />
              <path
                d="M60 44 Q72 37 82 44"
                fill="none"
                stroke="#021b20"
                strokeWidth="1.4"
                opacity="0.55"
              />
            </g>

            {state === 'speaking' ? (
              <ellipse
                cx="50"
                cy="69"
                rx="10"
                ry="6"
                fill={stateColor}
                className="sulti-orb-speaking-mouth"
                filter={`url(#${uid}-soft-glow)`}
              />
            ) : state === 'listening' ? (
              <circle cx="50" cy="69" r="4.4" fill={stateColor} filter={`url(#${uid}-soft-glow)`} />
            ) : state === 'thinking' ? (
              <>
                <path
                  d="M39 69 H61"
                  fill="none"
                  stroke={stateColor}
                  strokeWidth="4"
                  strokeLinecap="round"
                />
                <circle
                  cx="68"
                  cy="69"
                  r="2"
                  fill={stateColor}
                  className="sulti-orb-thinking-dot"
                />
                <circle
                  cx="74"
                  cy="69"
                  r="1.6"
                  fill={stateColor}
                  className="sulti-orb-thinking-dot"
                  style={{ animationDelay: '0.3s' }}
                />
              </>
            ) : (
              <path
                d="M37 66 Q50 77 63 66"
                fill="none"
                stroke={stateColor}
                strokeWidth="4"
                strokeLinecap="round"
                filter={`url(#${uid}-soft-glow)`}
              />
            )}
          </>
        )}
      </svg>
    </button>
  );
};
