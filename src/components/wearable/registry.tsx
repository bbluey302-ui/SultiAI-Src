import React from 'react';
import { OrbMotion, OrbState, SultiOrb } from './SultiOrb';

export const WEARABLE_THEMES = {
  dark: { label: 'Dark', bg: '#04121c', fg: '#e6fffb', border: 'rgba(45,212,191,0.35)' },
  light: { label: 'Light', bg: '#f4fbfa', fg: '#0b2b2a', border: 'rgba(20,184,166,0.35)' },
  ocean: {
    label: 'Ocean',
    bg: 'linear-gradient(160deg,#021b3a,#05547a)',
    fg: '#dff6ff',
    border: 'rgba(56,189,248,0.4)',
  },
  sunset: {
    label: 'Sunset',
    bg: 'linear-gradient(160deg,#2b0a3d,#a8324a)',
    fg: '#fff1e6',
    border: 'rgba(251,146,60,0.4)',
  },
  forest: {
    label: 'Forest',
    bg: 'linear-gradient(160deg,#04180f,#14532d)',
    fg: '#eafff1',
    border: 'rgba(52,211,153,0.4)',
  },
  neon: { label: 'Neon', bg: '#0a0014', fg: '#f0e6ff', border: 'rgba(232,121,249,0.5)' },
  amoled: { label: 'AMOLED', bg: '#000000', fg: '#ffffff', border: 'rgba(255,255,255,0.22)' },
} as const;

export type WearableThemeId = keyof typeof WEARABLE_THEMES | 'system';

export const WEARABLE_ACCENTS = {
  turquoise: '#14b8a6',
  purple: '#8b5cf6',
  orange: '#f97316',
  pink: '#ec4899',
  blue: '#3b82f6',
  green: '#22c55e',
} as const;

export type WearableAccentId = keyof typeof WEARABLE_ACCENTS;

export interface AvatarProps {
  state: OrbState;
  accentHex: string;
  size?: 'sm' | 'md';
  motion?: OrbMotion;
  onClick?: () => void;
  ariaLabel?: string;
}

const BaseAvatarButton: React.FC<AvatarProps & { children: React.ReactNode }> = ({
  state,
  accentHex,
  size = 'md',
  onClick,
  ariaLabel,
  children,
}) => {
  const dims = size === 'sm' ? 'w-14 h-14' : 'w-20 h-20';
  const ringColor =
    state === 'error' ? '#fb7185' : state === 'disconnected' ? '#78716c' : accentHex;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel || `SultiAI (${state})`}
      style={{
        borderColor: ringColor,
        boxShadow: state === 'disconnected' ? 'none' : `0 0 22px ${ringColor}66`,
      }}
      className={`relative ${dims} rounded-full border-2 bg-[#071622]/90 flex items-center justify-center transition-transform duration-300 active:scale-95 cursor-pointer select-none overflow-hidden ${
        state === 'listening' ? 'scale-105' : state === 'speaking' ? 'scale-[1.03]' : ''
      }`}
    >
      {state === 'thinking' && (
        <span
          aria-hidden
          style={{ borderColor: `${accentHex}99` }}
          className="absolute inset-1 rounded-full border-2 border-dashed animate-spin"
        />
      )}
      {state === 'listening' && (
        <span
          aria-hidden
          style={{ borderColor: `${accentHex}99` }}
          className="absolute inset-0 rounded-full border-2 animate-ping"
        />
      )}
      {children}
    </button>
  );
};

export const OrbAvatar: React.FC<AvatarProps> = ({
  state,
  accentHex,
  size = 'md',
  motion = 'full',
  onClick,
  ariaLabel,
}) => (
  <SultiOrb
    state={state}
    accentColor={accentHex}
    size={size}
    motion={motion}
    onClick={onClick}
    ariaLabel={ariaLabel}
  />
);

export const FaceAvatar: React.FC<AvatarProps> = (props) => {
  const { state, accentHex } = props;
  const color = state === 'error' ? '#fb7185' : accentHex;
  return (
    <BaseAvatarButton {...props}>
      <svg viewBox="0 0 64 64" className="w-3/4 h-3/4 relative z-10" aria-hidden>
        <path
          d="M16 19 Q22 15 27 19"
          fill="none"
          stroke={color}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M37 19 Q42 15 48 19"
          fill="none"
          stroke={color}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="22" cy="27" r={state === 'listening' ? 4.2 : 3.2} fill={color} />
        <circle cx="42" cy="27" r={state === 'listening' ? 4.2 : 3.2} fill={color} />
        <circle cx="15" cy="34" r="2.5" fill={color} opacity="0.35" />
        <circle cx="49" cy="34" r="2.5" fill={color} opacity="0.35" />
        {state === 'speaking' ? (
          <ellipse cx="32" cy="43" rx="6.5" ry="4.5" fill={color} className="animate-pulse" />
        ) : state === 'error' ? (
          <path
            d="M24 45 Q32 39 40 45"
            fill="none"
            stroke={color}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        ) : (
          <path
            d="M23 41 Q32 48 41 41"
            fill="none"
            stroke={color}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        )}
      </svg>
    </BaseAvatarButton>
  );
};

export const RobotAvatar: React.FC<AvatarProps> = (props) => {
  const { state, accentHex } = props;
  const color = state === 'error' ? '#fb7185' : accentHex;
  return (
    <BaseAvatarButton {...props}>
      <svg viewBox="0 0 64 64" className="w-3/4 h-3/4 relative z-10" aria-hidden>
        <rect x="16" y="18" width="10" height="8" rx="2" fill={color} />
        <rect x="38" y="18" width="10" height="8" rx="2" fill={color} />
        <rect
          x="20"
          y="38"
          width="24"
          height={state === 'speaking' ? 8 : 4}
          rx="2"
          fill={color}
          className={state === 'speaking' ? 'animate-pulse' : ''}
        />
      </svg>
    </BaseAvatarButton>
  );
};

export const CatAvatar: React.FC<AvatarProps> = (props) => {
  const { state, accentHex } = props;
  const color = state === 'error' ? '#fb7185' : accentHex;
  return (
    <BaseAvatarButton {...props}>
      <svg viewBox="0 0 64 64" className="w-3/4 h-3/4 relative z-10" aria-hidden>
        <polygon points="14,22 20,10 26,20" fill={color} opacity="0.8" />
        <polygon points="50,22 44,10 38,20" fill={color} opacity="0.8" />
        <circle cx="23" cy="29" r="3.5" fill={color} />
        <circle cx="41" cy="29" r="3.5" fill={color} />
        <path
          d="M26 40 Q32 45 38 40"
          fill="none"
          stroke={color}
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
    </BaseAvatarButton>
  );
};

export const WaveAvatar: React.FC<AvatarProps> = (props) => {
  const { state, accentHex } = props;
  const color = state === 'error' ? '#fb7185' : accentHex;
  const active = state === 'listening' || state === 'speaking' || state === 'thinking';
  return (
    <BaseAvatarButton {...props}>
      <div className="flex items-center gap-1 relative z-10" aria-hidden>
        {[12, 22, 28, 22, 12].map((h, idx) => (
          <span
            key={idx}
            style={{
              height: active ? `${h}px` : `${Math.max(6, Math.round(h * 0.45))}px`,
              backgroundColor: color,
            }}
            className={`w-1.5 rounded-full transition-all duration-200 ${active ? 'animate-pulse' : ''}`}
          />
        ))}
      </div>
    </BaseAvatarButton>
  );
};

export const DotAvatar: React.FC<AvatarProps> = (props) => {
  const { state, accentHex } = props;
  const color = state === 'error' ? '#fb7185' : accentHex;
  return (
    <BaseAvatarButton {...props}>
      <span
        aria-hidden
        style={{ backgroundColor: color }}
        className={`w-5 h-5 rounded-full ${state !== 'idle' ? 'animate-pulse' : ''}`}
      />
    </BaseAvatarButton>
  );
};

export const WEARABLE_AVATARS = {
  orb: OrbAvatar,
  face: FaceAvatar,
  robot: RobotAvatar,
  cat: CatAvatar,
  wave: WaveAvatar,
  minimal: DotAvatar,
} as const;

export type WearableAvatarId = keyof typeof WEARABLE_AVATARS;

export interface ClockFaceProps {
  now: Date;
  timeFormat: '12h' | '24h';
  timezone: string;
  accentHex: string;
}

function getTimeParts(now: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hour12: false,
  }).formatToParts(now);
  return {
    h: Number(parts.find((p) => p.type === 'hour')?.value || 0),
    m: Number(parts.find((p) => p.type === 'minute')?.value || 0),
    s: Number(parts.find((p) => p.type === 'second')?.value || 0),
  };
}

const CLOCK_MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const CLOCK_SERIF = 'Georgia, "Times New Roman", serif';
const ROMAN_NUMERALS = ['Ⅻ', 'Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ', 'Ⅶ', 'Ⅷ', 'Ⅸ', 'Ⅹ', 'Ⅺ'];

interface ClockInfo {
  hour24: number;
  hour12: number;
  minute: number;
  second: number;
  ampm: 'AM' | 'PM';
  time: string;
  dayDate: string;
}

function getClockInfo(now: Date, timezone: string, timeFormat: '12h' | '24h'): ClockInfo {
  const { h, m, s } = getTimeParts(now, timezone);
  const hour24 = ((h % 24) + 24) % 24;
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const ampm: 'AM' | 'PM' = hour24 < 12 ? 'AM' : 'PM';
  const time =
    timeFormat === '24h'
      ? `${String(hour24).padStart(2, '0')}:${String(m).padStart(2, '0')}`
      : `${hour12}:${String(m).padStart(2, '0')}`;
  const dp = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).formatToParts(now);
  const part = (type: string) => dp.find((p) => p.type === type)?.value || '';
  return {
    hour24,
    hour12,
    minute: m,
    second: s,
    ampm,
    time,
    dayDate: `${part('weekday')}, ${part('month')} ${part('day')}`.toUpperCase(),
  };
}

/** Point on a circle; deg is clockwise from 12 o'clock. */
function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = (deg * Math.PI) / 180;
  return { x: cx + r * Math.sin(rad), y: cy - r * Math.cos(rad) };
}

const AnalogFace: React.FC<ClockFaceProps & { roman?: boolean }> = ({
  now,
  timeFormat,
  timezone,
  accentHex,
  roman = false,
}) => {
  const info = getClockInfo(now, timezone, timeFormat);
  const cx = 100;
  const cy = 96;
  const hourDeg = (info.hour24 % 12) * 30 + info.minute * 0.5;
  const minDeg = info.minute * 6 + info.second * 0.1;
  const secDeg = info.second * 6;

  const hand = (deg: number, len: number, tail: number) => {
    const a = polar(cx, cy, len, deg);
    const b = polar(cx, cy, -tail, deg);
    return { x1: b.x, y1: b.y, x2: a.x, y2: a.y };
  };
  const hourHand = hand(hourDeg, 44, 10);
  const minHand = hand(minDeg, 64, 12);
  const secHand = hand(secDeg, 72, 16);

  return (
    <svg
      viewBox="0 0 200 200"
      className="block w-full h-full"
      role="img"
      aria-label={roman ? 'Roman numeral watch face' : 'Analog watch face'}
    >
      <circle cx={cx} cy={cy} r="84" fill={accentHex} opacity="0.05" />
      <circle
        cx={cx}
        cy={cy}
        r="84"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.28"
        strokeWidth="2"
      />
      <circle
        cx={cx}
        cy={cy}
        r="76"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.12"
        strokeWidth="1"
      />

      {roman
        ? ROMAN_NUMERALS.map((numeral, i) => {
            const p = polar(cx, cy, 58, i * 30);
            return (
              <text
                key={i}
                x={p.x}
                y={p.y}
                textAnchor="middle"
                dominantBaseline="central"
                fill="currentColor"
                fontSize="17"
                fontFamily={CLOCK_SERIF}
                fontWeight="700"
              >
                {numeral}
              </text>
            );
          })
        : Array.from({ length: 60 }, (_, i) => {
            const isHour = i % 5 === 0;
            const p1 = polar(cx, cy, isHour ? 62 : 68, i * 6);
            const p2 = polar(cx, cy, 76, i * 6);
            return (
              <line
                key={i}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke="currentColor"
                strokeOpacity={isHour ? 0.85 : 0.3}
                strokeWidth={isHour ? 4 : 1.4}
                strokeLinecap="round"
              />
            );
          })}

      <line {...hourHand} stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
      <line {...minHand} stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
      <line {...secHand} stroke={accentHex} strokeWidth="1.8" strokeLinecap="round" />
      <circle cx={cx} cy={cy} r="7" fill={accentHex} />
      <circle cx={cx} cy={cy} r="2.6" fill="#04121c" />

      <text
        x={cx}
        y={186}
        textAnchor="middle"
        fontFamily={CLOCK_MONO}
        fontSize="11"
        letterSpacing="1.5"
        fill="currentColor"
        opacity="0.6"
      >
        {`${info.time}${timeFormat === '12h' ? ` ${info.ampm}` : ''} · ${info.dayDate}`}
      </text>
    </svg>
  );
};

export const AnalogClock: React.FC<ClockFaceProps> = (props) => <AnalogFace {...props} />;
export const RomanClock: React.FC<ClockFaceProps> = (props) => <AnalogFace {...props} roman />;

export const DigitalClock: React.FC<ClockFaceProps> = ({
  now,
  timeFormat,
  timezone,
  accentHex,
}) => {
  const info = getClockInfo(now, timezone, timeFormat);
  return (
    <svg
      viewBox="0 0 200 200"
      className="block w-full h-full"
      role="img"
      aria-label="Digital watch face"
    >
      <circle cx="100" cy="100" r="96" fill={accentHex} opacity="0.06" />
      <circle
        cx="100"
        cy="100"
        r="96"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.18"
        strokeWidth="1.5"
      />
      <text
        x="100"
        y="90"
        textAnchor="middle"
        dominantBaseline="middle"
        fontFamily={CLOCK_MONO}
        fontSize="56"
        fontWeight="700"
        fill={accentHex}
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        {info.time}
      </text>
      {timeFormat === '12h' && (
        <text
          x="100"
          y="124"
          textAnchor="middle"
          fontFamily={CLOCK_MONO}
          fontSize="15"
          fontWeight="600"
          letterSpacing="3"
          fill="currentColor"
          opacity="0.7"
        >
          {info.ampm}
        </text>
      )}
      <text
        x="100"
        y="156"
        textAnchor="middle"
        fontFamily={CLOCK_MONO}
        fontSize="13"
        letterSpacing="3"
        fill="currentColor"
        opacity="0.6"
      >
        {info.dayDate}
      </text>
    </svg>
  );
};

export const NeonClock: React.FC<ClockFaceProps> = ({ now, timeFormat, timezone, accentHex }) => {
  const info = getClockInfo(now, timezone, timeFormat);
  return (
    <svg
      viewBox="0 0 200 200"
      className="block w-full h-full"
      role="img"
      aria-label="Neon watch face"
    >
      <circle cx="100" cy="100" r="96" fill="#070212" />
      <circle
        cx="100"
        cy="100"
        r="88"
        fill="none"
        stroke={accentHex}
        strokeOpacity="0.35"
        strokeWidth="1.5"
      />
      <text
        x="100"
        y="90"
        textAnchor="middle"
        dominantBaseline="middle"
        fontFamily={CLOCK_MONO}
        fontSize="54"
        fontWeight="700"
        fill={accentHex}
        style={{
          fontVariantNumeric: 'tabular-nums',
          filter: `drop-shadow(0 0 6px ${accentHex}) drop-shadow(0 0 14px ${accentHex}88)`,
        }}
      >
        {info.time}
      </text>
      {timeFormat === '12h' && (
        <text
          x="100"
          y="124"
          textAnchor="middle"
          fontFamily={CLOCK_MONO}
          fontSize="14"
          fontWeight="600"
          letterSpacing="3"
          fill={accentHex}
          opacity="0.85"
          style={{ filter: `drop-shadow(0 0 4px ${accentHex}66)` }}
        >
          {info.ampm}
        </text>
      )}
      <text
        x="100"
        y="156"
        textAnchor="middle"
        fontFamily={CLOCK_MONO}
        fontSize="13"
        letterSpacing="3"
        fill={accentHex}
        opacity="0.7"
        style={{ filter: `drop-shadow(0 0 4px ${accentHex}66)` }}
      >
        {info.dayDate}
      </text>
    </svg>
  );
};

export const MinimalClock: React.FC<ClockFaceProps> = ({
  now,
  timeFormat,
  timezone,
  accentHex,
}) => {
  const info = getClockInfo(now, timezone, timeFormat);
  return (
    <svg
      viewBox="0 0 200 200"
      className="block w-full h-full"
      role="img"
      aria-label="Minimal watch face"
    >
      <text
        x="100"
        y="92"
        textAnchor="middle"
        dominantBaseline="middle"
        fontFamily={CLOCK_MONO}
        fontSize="46"
        fontWeight="500"
        fill="currentColor"
        opacity="0.85"
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        {info.time}
      </text>
      {timeFormat === '12h' && (
        <text
          x="100"
          y="124"
          textAnchor="middle"
          fontFamily={CLOCK_MONO}
          fontSize="13"
          fontWeight="500"
          letterSpacing="2.5"
          fill="currentColor"
          opacity="0.55"
        >
          {info.ampm}
        </text>
      )}
      <text
        x="100"
        y="152"
        textAnchor="middle"
        fontFamily={CLOCK_MONO}
        fontSize="11"
        letterSpacing="3"
        fill="currentColor"
        opacity="0.45"
      >
        {info.dayDate}
      </text>
    </svg>
  );
};

export const RingClock: React.FC<ClockFaceProps> = ({ now, timeFormat, timezone, accentHex }) => {
  const info = getClockInfo(now, timezone, timeFormat);
  const r = 84;
  const circumference = 2 * Math.PI * r;
  const progress = (info.second / 60) * circumference;
  return (
    <svg
      viewBox="0 0 200 200"
      className="block w-full h-full"
      role="img"
      aria-label="Ring watch face"
    >
      <circle
        cx="100"
        cy="100"
        r={r}
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.16"
        strokeWidth="9"
      />
      <circle
        cx="100"
        cy="100"
        r={r}
        fill="none"
        stroke={accentHex}
        strokeWidth="9"
        strokeLinecap="round"
        strokeDasharray={`${progress} ${circumference}`}
        transform="rotate(-90 100 100)"
        style={{ filter: `drop-shadow(0 0 5px ${accentHex}88)` }}
      />
      <text
        x="100"
        y="92"
        textAnchor="middle"
        dominantBaseline="middle"
        fontFamily={CLOCK_MONO}
        fontSize="44"
        fontWeight="700"
        fill="currentColor"
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        {info.time}
      </text>
      {timeFormat === '12h' && (
        <text
          x="100"
          y="120"
          textAnchor="middle"
          fontFamily={CLOCK_MONO}
          fontSize="14"
          fontWeight="600"
          fill={accentHex}
        >
          {info.ampm}
        </text>
      )}
      <text
        x="100"
        y="148"
        textAnchor="middle"
        fontFamily={CLOCK_MONO}
        fontSize="11"
        letterSpacing="2.5"
        fill="currentColor"
        opacity="0.5"
      >
        {info.dayDate}
      </text>
    </svg>
  );
};

// Visual clock preview components for settings modal
export const AnalogClockPreview: React.FC<{ accentHex: string; size?: number }> = ({
  accentHex,
  size = 64,
}) => {
  const now = new Date();
  const { h, m } = getTimeParts(now, 'Asia/Manila');
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-label="Analog clock preview">
      <circle
        cx="32"
        cy="32"
        r="28"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.2"
        strokeWidth="2"
      />
      {/* Hour marks */}
      {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((angle) => (
        <line
          key={angle}
          x1="32"
          y1="8"
          x2="32"
          y2="14"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          transform={`rotate(${angle} 32 32)`}
        />
      ))}
      <line
        x1="32"
        y1="32"
        x2="32"
        y2="16"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        transform={`rotate(${(h % 12) * 30 + m * 0.5} 32 32)`}
      />
      <line
        x1="32"
        y1="32"
        x2="32"
        y2="10"
        stroke={accentHex}
        strokeWidth="2.5"
        strokeLinecap="round"
        transform={`rotate(${m * 6} 32 32)`}
      />
      <circle cx="32" cy="32" r="3" fill={accentHex} />
    </svg>
  );
};

export const DigitalClockPreview: React.FC<{ accentHex: string; size?: number }> = ({
  accentHex,
  size = 64,
}) => {
  const now = new Date();
  const formatted = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(now);
  return (
    <div
      style={{ width: size, height: size }}
      className="flex items-center justify-center"
      aria-label="Digital clock preview"
    >
      <span
        style={{ color: accentHex, fontSize: `${size * 0.18}px` }}
        className="font-mono font-bold"
      >
        {formatted}
      </span>
    </div>
  );
};

export const MinimalClockPreview: React.FC<{ accentHex: string; size?: number }> = ({
  accentHex,
  size = 64,
}) => {
  const now = new Date();
  const formatted = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(now);
  return (
    <div
      style={{ width: size, height: size }}
      className="flex items-center justify-center"
      aria-label="Minimal clock preview"
    >
      <span className="font-mono font-semibold opacity-80" style={{ fontSize: `${size * 0.15}px` }}>
        {formatted}
      </span>
    </div>
  );
};

export const RomanClockPreview: React.FC<{ accentHex: string; size?: number }> = ({
  accentHex,
  size = 64,
}) => {
  const now = new Date();
  const { h, m } = getTimeParts(now, 'Asia/Manila');
  const romanNumerals = ['Ⅻ', 'Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ', 'Ⅶ', 'Ⅷ', 'Ⅸ', 'Ⅹ', 'Ⅺ'];
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-label="Roman clock preview">
      <circle
        cx="32"
        cy="32"
        r="28"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.2"
        strokeWidth="2"
      />
      {/* Roman numerals */}
      {romanNumerals.map((numeral, i) => {
        const angle = i * 30 - 90;
        const rad = (angle * Math.PI) / 180;
        const x = 32 + 24 * Math.cos(rad);
        const y = 32 + 24 * Math.sin(rad);
        return (
          <text
            key={i}
            x={x}
            y={y + 4}
            textAnchor="middle"
            dominantBaseline="middle"
            fill="currentColor"
            fontSize="10"
            fontWeight="bold"
            fontFamily="serif"
          >
            {numeral}
          </text>
        );
      })}
      <line
        x1="32"
        y1="32"
        x2="32"
        y2="16"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        transform={`rotate(${(h % 12) * 30 + m * 0.5} 32 32)`}
      />
      <line
        x1="32"
        y1="32"
        x2="32"
        y2="10"
        stroke={accentHex}
        strokeWidth="2.5"
        strokeLinecap="round"
        transform={`rotate(${m * 6} 32 32)`}
      />
      <circle cx="32" cy="32" r="3" fill={accentHex} />
    </svg>
  );
};

export const NeonClockPreview: React.FC<{ accentHex: string; size?: number }> = ({
  accentHex,
  size = 64,
}) => {
  const now = new Date();
  const formatted = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(now);
  return (
    <div
      style={{ width: size, height: size }}
      className="flex items-center justify-center"
      aria-label="Neon clock preview"
    >
      <span
        style={{
          color: accentHex,
          textShadow: `0 0 8px ${accentHex}, 0 0 16px ${accentHex}`,
          fontWeight: 'bold',
          fontSize: `${size * 0.18}px`,
        }}
        className="font-mono"
      >
        {formatted}
      </span>
    </div>
  );
};

export const RingClockPreview: React.FC<{ accentHex: string; size?: number }> = ({
  accentHex,
  size = 64,
}) => {
  const now = new Date();
  const { s } = getTimeParts(now, 'Asia/Manila');
  const dash = Math.round((s / 60) * 100);
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-label="Ring clock preview">
      <circle
        cx="32"
        cy="32"
        r="26"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.15"
        strokeWidth="4"
      />
      <circle
        cx="32"
        cy="32"
        r="26"
        fill="none"
        stroke={accentHex}
        strokeWidth="4"
        strokeDasharray={`${dash} 100`}
        strokeLinecap="round"
        transform="rotate(-90 32 32)"
        style={{ filter: `drop-shadow(0 0 4px ${accentHex})` }}
      />
      <circle cx="32" cy="32" r="4" fill={accentHex} />
    </svg>
  );
};

export const AutoRotatePreview: React.FC<{ accentHex: string; size?: number }> = ({
  accentHex,
  size = 64,
}) => {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-label="Auto rotate preview">
      <circle
        cx="32"
        cy="32"
        r="26"
        fill="none"
        stroke={accentHex}
        strokeOpacity="0.3"
        strokeWidth="2"
        strokeDasharray="8,8"
      />
      <path
        d="M32 10 L26 18 M32 10 L38 18"
        stroke={accentHex}
        strokeWidth="2.5"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M32 54 L26 46 M32 54 L38 46"
        stroke={accentHex}
        strokeWidth="2.5"
        strokeLinecap="round"
        fill="none"
      />
      <text
        x="32"
        y="36"
        textAnchor="middle"
        dominantBaseline="middle"
        fill={accentHex}
        fontSize="10"
        fontWeight="bold"
      >
        AUTO
      </text>
    </svg>
  );
};

export const HiddenClockPreview: React.FC<{ accentHex: string; size?: number }> = ({
  accentHex,
  size = 64,
}) => {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-label="Hidden clock preview">
      <circle
        cx="32"
        cy="32"
        r="26"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.1"
        strokeWidth="2"
        strokeDasharray="6,6"
      />
      <line
        x1="16"
        y1="48"
        x2="48"
        y2="16"
        stroke="currentColor"
        strokeOpacity="0.3"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <text
        x="32"
        y="36"
        textAnchor="middle"
        dominantBaseline="middle"
        fill="currentColor"
        fontSize="9"
        opacity="0.4"
      >
        No Clock
      </text>
    </svg>
  );
};

export const WEARABLE_CLOCKS = {
  analog: AnalogClock,
  digital: DigitalClock,
  minimal: MinimalClock,
  roman: RomanClock,
  neon: NeonClock,
  ring: RingClock,
} as const;

export type WearableClockId = keyof typeof WEARABLE_CLOCKS | 'auto' | 'hidden';
