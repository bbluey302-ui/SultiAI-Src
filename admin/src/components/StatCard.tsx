import type { ReactNode } from 'react';
import { Card } from './ui';

const toneMap = {
  brand: { icon: 'bg-brand-soft text-brand ring-brand/20' },
  green: { icon: 'bg-success-soft text-success ring-success/20' },
  amber: { icon: 'bg-warning-soft text-warning ring-warning/20' },
  red: { icon: 'bg-danger-soft text-danger ring-danger/20' },
  violet: { icon: 'bg-violet-soft text-violet ring-violet/20' },
} as const;

/** Tiny inline sparkline — decorative, aria-hidden, values normalised to the box. */
function Sparkline({ data }: { data: number[]; color?: string }) {
  if (data.length < 2) return null;
  const w = 72;
  const h = 24;
  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const range = max - min || 1;
  const step = w / (data.length - 1);
  const pts = data.map((v, i) => `${(i * step).toFixed(1)},${(h - 2 - ((v - min) / range) * (h - 4)).toFixed(1)}`);
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="overflow-visible">
      <polyline
        points={pts.join(' ')}
        fill="none"
        stroke="var(--brand)"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.85"
      />
    </svg>
  );
}

function TrendChip({ delta }: { delta: string }) {
  const positive = /^[+↑]/.test(delta.trim());
  const negative = /^[-↓]/.test(delta.trim());
  const tone = positive
    ? 'text-success'
    : negative
      ? 'text-danger'
      : 'text-ink-faint';
  return (
    <span className={`inline-flex items-center gap-1 text-[11px] font-medium tabular-nums ${tone}`}>
      {positive ? '↑' : negative ? '↓' : null}
      {delta}
    </span>
  );
}

/**
 * KPI card: muted 12px label, 28px tabular value, optional trend chip and
 * sparkline, small tone icon on the right. Equal height across a row.
 */
export function StatCard({
  label,
  value,
  delta,
  tone = 'brand',
  icon,
  spark,
  emphasis = false,
}: {
  label: string;
  value: string | number;
  delta?: string;
  tone?: keyof typeof toneMap;
  icon?: ReactNode;
  /** Optional series rendered as a small sparkline (bottom-right). */
  spark?: number[];
  /** Renders the raised surface for the one metric that leads a group. */
  emphasis?: boolean;
}) {
  const t = toneMap[tone];

  return (
    <Card level={emphasis ? 3 : 2} className="flex h-full flex-col p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-ink-faint">{label}</p>
        {icon && (
          <span
            aria-hidden="true"
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] text-[13px] ring-1 ring-inset ${t.icon}`}
          >
            {icon}
          </span>
        )}
      </div>
      <div className="mt-2 flex items-end justify-between gap-3">
        <p className="text-[28px] leading-8 font-semibold tracking-tight tabular-nums text-ink">
          {value}
        </p>
        {spark && spark.length > 1 && <Sparkline data={spark} />}
      </div>
      {delta && (
        <div className="mt-1.5">
          <TrendChip delta={delta} />
        </div>
      )}
    </Card>
  );
}
