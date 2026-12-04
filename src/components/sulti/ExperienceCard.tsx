import React from 'react';
import { ArrowRight, ChevronRight } from 'lucide-react';
import { sounds } from '../../utils/soundEffects';

export type ExperienceAccent = 'brand' | 'cyan' | 'teal';

const ACCENT: Record<
  ExperienceAccent,
  { tile: string; badge: string; action: string; hoverBorder: string }
> = {
  brand: {
    tile: 'border-brand/20 bg-brand/10 text-brand',
    badge: 'border-brand/20 bg-brand/10 text-brand',
    action: 'text-brand',
    hoverBorder: 'hover:border-brand/40',
  },
  cyan: {
    tile: 'border-cyan-500/25 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
    badge: 'border-cyan-500/20 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
    action: 'text-cyan-700 dark:text-cyan-300',
    hoverBorder: 'hover:border-cyan-500/40',
  },
  teal: {
    tile: 'border-teal-500/25 bg-teal-500/10 text-teal-700 dark:text-teal-300',
    badge: 'border-teal-500/20 bg-teal-500/10 text-teal-700 dark:text-teal-300',
    action: 'text-teal-700 dark:text-teal-300',
    hoverBorder: 'hover:border-teal-500/40',
  },
};

interface FeaturedExperienceCardProps {
  title: string;
  description: string;
  actionLabel: string;
  badge?: string;
  icon: React.ReactNode;
  onClick: () => void;
}

/**
 * The single primary action on the hub. Larger surface, gentle brand gradient,
 * one badge, one prominent CTA — everything else is deliberately quieter.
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
    className="featured-card press group w-full p-4 text-left min-[360px]:p-5"
  >
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-12)] border border-brand/20 bg-brand/10 text-brand">
          {icon}
        </span>
        <div className="min-w-0">
          <span className="text-xs font-semibold leading-none text-brand">Featured mode</span>
          <h3 className="mt-1 text-xl font-extrabold leading-tight tracking-tight text-ink">
            {title}
          </h3>
        </div>
      </div>

      {badge && (
        <span
          className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold leading-none ${ACCENT.brand.badge}`}
        >
          {badge}
        </span>
      )}
    </div>

    <p className="mt-2 text-sm leading-snug text-muted">{description}</p>

    <span className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-12)] bg-brand px-4 text-sm font-bold text-on-brand shadow-[var(--shadow-1)] transition-transform group-active:scale-[0.99]">
      {actionLabel}
      <ArrowRight
        className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
        aria-hidden
      />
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
 * Compact 2-column mode tile: icon, title, one-line description, one badge,
 * and a clear action trigger pinned to the bottom. Single button target so
 * the whole tile is comfortably tappable.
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
      className={`surface-card press group flex min-h-[148px] w-full flex-col items-start p-4 text-left ${theme.hoverBorder}`}
    >
      <div className="flex w-full items-start justify-between gap-2">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-12)] border ${theme.tile}`}
        >
          {icon}
        </span>

        {badge && (
          <span
            className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-semibold leading-tight ${theme.badge}`}
          >
            {badge}
          </span>
        )}
      </div>

      <h3 className="mt-3 text-base font-extrabold leading-tight text-ink">{title}</h3>
      <p className="mt-1 line-clamp-1 text-xs leading-snug text-muted">{description}</p>

      {actionLabel && (
        <span
          className={`mt-auto flex items-center gap-1 pt-3 text-[11px] font-bold ${theme.action}`}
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
}

/**
 * Full-width horizontal mode card: icon on the left, title + one-line
 * description in the middle, action label + chevron on the right. Kept as a
 * single button so a third mode never leaves an orphan tile in the grid.
 */
export const ExperienceRow: React.FC<ExperienceRowProps> = ({
  title,
  description,
  badge,
  actionLabel,
  icon,
  accent = 'brand',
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
      className={`surface-card press group flex min-h-11 w-full items-center gap-3 p-3.5 text-left ${theme.hoverBorder}`}
    >
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-12)] border ${theme.tile}`}
      >
        {icon}
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-sm font-extrabold leading-tight text-ink">{title}</span>
          {badge && (
            <span
              className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-tight ${theme.badge}`}
            >
              {badge}
            </span>
          )}
        </span>
        <span className="mt-0.5 line-clamp-1 text-xs leading-snug text-muted">{description}</span>
      </span>

      {actionLabel && (
        <span
          className={`hidden shrink-0 items-center gap-1 text-[11px] font-bold sm:flex ${theme.action}`}
        >
          {actionLabel}
          <ArrowRight
            className="h-3 w-3 transition-transform group-hover:translate-x-0.5"
            aria-hidden
          />
        </span>
      )}
      <ChevronRight
        className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-brand"
        aria-hidden
      />
    </button>
  );
};
