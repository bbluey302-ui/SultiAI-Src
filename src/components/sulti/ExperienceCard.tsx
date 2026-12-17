import React from 'react';
import { ArrowRight, ChevronRight } from 'lucide-react';
import { sounds } from '../../utils/soundEffects';

export type ExperienceAccent = 'brand' | 'cyan' | 'teal';

const ACCENT: Record<
  ExperienceAccent,
  { tile: string; badge: string; pill: string; hoverBorder: string }
> = {
  brand: {
    tile: 'border-brand/20 bg-brand/10 text-brand',
    badge: 'border-line bg-elevated/70 text-muted',
    pill: 'bg-brand text-on-brand group-hover:bg-brand/90',
    hoverBorder: 'hover:border-brand/50',
  },
  cyan: {
    tile: 'border-cyan-500/25 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
    badge: 'border-line bg-elevated/70 text-muted',
    pill: 'bg-cyan-600 text-on-brand group-hover:bg-cyan-500',
    hoverBorder: 'hover:border-cyan-500/40',
  },
  teal: {
    tile: 'border-teal-500/25 bg-teal-500/10 text-teal-700 dark:text-teal-300',
    badge: 'border-line bg-elevated/70 text-muted',
    pill: 'bg-teal-700 text-on-brand group-hover:bg-teal-600',
    hoverBorder: 'hover:border-teal-600/70',
  },
};

interface FeaturedExperienceCardProps {
  title: string;
  description?: string;
  actionLabel: string;
  badge?: string;
  icon: React.ReactNode;
  onClick: () => void;
}

/**
 * The single primary action on the hub: a compact horizontal composition —
 * icon, title + one-line description, and a circular CTA on the trailing edge.
 * Deliberately shorter than a stacked card so the modes below stay above
 * the fold on small phones.
 */
export const FeaturedExperienceCard: React.FC<FeaturedExperienceCardProps> = ({
  title,
  description,
  actionLabel,
  badge,
  icon,
  onClick,
}) => (
  <button
    type="button"
    onClick={() => {
      sounds.playTap();
      onClick();
    }}
    aria-label={actionLabel}
    className="featured-card press group flex w-full items-center gap-2.5 p-3 text-left"
  >
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-12)] border border-brand/25 bg-brand/10 text-brand shadow-[var(--shadow-1)]">
      {icon}
    </span>

    <span className="min-w-0 flex-1">
      {badge && (
        <span className="rounded-full border border-line bg-elevated/70 px-2 py-0.5 text-[10px] font-semibold leading-none text-muted">
          {badge}
        </span>
      )}
      <span className="block text-sm font-extrabold leading-tight tracking-tight text-ink">
        {title}
      </span>
      {description && (
        <span className="mt-0.5 block text-xs font-medium leading-snug text-muted">
          {description}
        </span>
      )}
    </span>

    <span
      className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-teal-700 px-2.5 py-1 text-[10px] font-bold text-on-brand shadow-[var(--shadow-1)] transition-all group-hover:bg-teal-600 group-hover:shadow-md"
      aria-hidden
    >
      {actionLabel}
      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
    </span>
  </button>
);

interface ExperienceTileProps {
  title: string;
  description: string;
  badge?: string;
  actionLabel?: string;
  icon: React.ReactNode;
  accent?: ExperienceAccent;
  onClick: () => void;
}

/**
 * Balanced 2-column mode tile: accent icon chip, bold title, two-line
 * description, and a compact accent action cue pinned to the bottom.
 */
export const ExperienceTile: React.FC<ExperienceTileProps> = ({
  title,
  description,
  badge,
  actionLabel,
  icon,
  accent = 'teal',
  onClick,
}) => {
  const theme = ACCENT[accent];

  return (
    <button
      type="button"
      onClick={() => {
        sounds.playTap();
        onClick();
      }}
      aria-label={`${title}. ${actionLabel || description}`}
      className={`rounded-2xl border border-teal-200/70 dark:border-teal-500/20 bg-gradient-to-br from-teal-50/90 via-white to-cyan-50/60 dark:from-teal-950/30 dark:via-[#1B3242] dark:to-cyan-950/20 shadow-2xs press group flex h-full min-h-[150px] w-full flex-col items-start p-3.5 text-left ${theme.hoverBorder}`}
    >
      <div className="flex w-full items-start justify-between gap-2">
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-12)] border ${theme.tile}`}
        >
          {icon}
        </span>

        {badge && (
          <span
            className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-tight ${theme.badge}`}
          >
            {badge}
          </span>
        )}
      </div>

      <h3 className="mt-3 text-[15px] font-extrabold leading-tight tracking-tight text-ink">
        {title}
      </h3>
      <p className="mt-1 line-clamp-2 text-xs leading-snug text-muted">{description}</p>

      {actionLabel && (
        <span
          className={`mt-auto flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold transition-colors ${theme.pill}`}
        >
          {actionLabel}
          <ArrowRight
            className="h-3 w-3 transition-transform group-hover:translate-x-0.5"
            aria-hidden
          />
        </span>
      )}
    </button>
  );
};

interface ExperienceRowProps {
  title: string;
  description: string;
  badge?: string;
  actionLabel?: string;
  icon: React.ReactNode;
  accent?: ExperienceAccent;
  onClick: () => void;
  /** 'tool' renders a quieter supporting-tool row: neutral icon, tighter padding. */
  variant?: 'mode' | 'tool';
}

/**
 * Full-width horizontal card. 'mode' rows are primary navigation surfaces;
 * 'tool' rows are compact supporting utilities with a neutral icon chip.
 */
export const ExperienceRow: React.FC<ExperienceRowProps> = ({
  title,
  description,
  badge,
  actionLabel,
  icon,
  accent = 'brand',
  onClick,
  variant = 'mode',
}) => {
  const theme = ACCENT[accent];
  const isTool = variant === 'tool';

  return (
    <button
      type="button"
      onClick={() => {
        sounds.playTap();
        onClick();
      }}
      aria-label={`${title}. ${actionLabel || description}`}
      className={`press group flex w-full items-center text-left rounded-2xl border-2 border-ink/40 dark:border-white/40 bg-gradient-to-br from-teal-50/90 via-white to-cyan-50/60 dark:from-teal-950/30 dark:via-[#1B3242] dark:to-cyan-950/20 shadow-md ${
        isTool ? 'gap-2.5 p-3' : 'gap-3 p-3.5'
      } ${theme.hoverBorder}`}
    >
      <span
        className={`flex shrink-0 items-center justify-center rounded-[var(--radius-12)] border ${
          isTool ? `h-9 w-9 border ${theme.tile}` : `h-10 w-10 border ${theme.tile}`
        }`}
      >
        {icon}
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-sm font-extrabold leading-tight text-ink">{title}</span>
          {badge && (
            <span
              className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-tight ${theme.badge}`}
            >
              {badge}
            </span>
          )}
        </span>
        <span className="mt-0.5 line-clamp-2 text-xs leading-snug text-muted">{description}</span>
      </span>

      {isTool && actionLabel ? (
        <span
          className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold ${theme.pill}`}
        >
          {actionLabel}
          <ChevronRight className="h-3 w-3" aria-hidden />
        </span>
      ) : !isTool && actionLabel ? (
        <span
          className={`hidden shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold sm:flex ${theme.pill}`}
        >
          {actionLabel}
          <ArrowRight
            className="h-3 w-3 transition-transform group-hover:translate-x-0.5"
            aria-hidden
          />
        </span>
      ) : (
        <ChevronRight
          className={`h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 ${
            isTool ? 'text-muted/60 group-hover:text-ink' : 'text-muted group-hover:text-brand'
          }`}
          aria-hidden
        />
      )}
    </button>
  );
};
