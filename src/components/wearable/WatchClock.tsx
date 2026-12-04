import React, { useEffect, useState } from 'react';

export type WatchClockStyle = 'digital' | 'analog' | 'minimal' | 'hidden';
export type WatchTimeFormat = '12h' | '24h';

interface WatchClockProps {
  style: WatchClockStyle;
  timeFormat: WatchTimeFormat;
  timezone?: string;
}

export const WatchClock: React.FC<WatchClockProps> = ({
  style,
  timeFormat,
  timezone = 'Asia/Manila',
}) => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (style === 'hidden') return;
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, [style]);

  if (style === 'hidden') return null;

  if (style === 'analog') {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      hour12: false,
    }).formatToParts(now);

    const h = Number(parts.find((p) => p.type === 'hour')?.value || 0) % 12;
    const m = Number(parts.find((p) => p.type === 'minute')?.value || 0);
    const s = Number(parts.find((p) => p.type === 'second')?.value || 0);

    const hourDeg = h * 30 + m * 0.5;
    const minDeg = m * 6;
    const secDeg = s * 6;

    return (
      <svg viewBox="0 0 40 40" className="w-8 h-8" aria-label="Analog watch clock">
        <circle
          cx="20"
          cy="20"
          r="18"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.3"
          strokeWidth="1.5"
        />
        <line
          x1="20"
          y1="20"
          x2="20"
          y2="11"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          transform={`rotate(${hourDeg} 20 20)`}
        />
        <line
          x1="20"
          y1="20"
          x2="20"
          y2="7"
          stroke="#2dd4bf"
          strokeWidth="1.5"
          strokeLinecap="round"
          transform={`rotate(${minDeg} 20 20)`}
        />
        <line
          x1="20"
          y1="20"
          x2="20"
          y2="6"
          stroke="#67e8f9"
          strokeWidth="0.9"
          strokeLinecap="round"
          transform={`rotate(${secDeg} 20 20)`}
        />
        <circle cx="20" cy="20" r="1.5" fill="#2dd4bf" />
      </svg>
    );
  }

  const formatted = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: timeFormat === '12h',
  }).format(now);

  return (
    <span
      className={`font-mono font-bold tracking-tight ${
        style === 'minimal' ? 'text-[10px] opacity-75' : 'text-xs text-teal-300'
      }`}
    >
      {formatted}
    </span>
  );
};
