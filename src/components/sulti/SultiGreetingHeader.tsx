import React from 'react';
import { Coins, Plus, Sparkles } from 'lucide-react';
import { formatTokens } from '../../services/tokenService';

export interface HeaderStat {
  id: string;
  emoji: string;
  value: string | number;
  label: string;
}

interface SultiGreetingHeaderProps {
  userName?: string;
  /** Compact subtitle shown under the greeting */
  tagline?: string;
  /** Live stats rendered in the single-row strip (Chats, Voice sessions) */
  stats?: HeaderStat[];
  onOpenMascot?: () => void;
  /** AI token balance shown as the first strip cell */
  tokenBalance?: number | null;
  tokenPlan?: string;
  tokenLoading?: boolean;
  onOpenTokenStore?: () => void;
  /** Shows shimmer placeholders while activity counts are loading */
  statsLoading?: boolean;
}

/**
 * Full-bleed welcome band for the Sulti AI hub.
 * The gradient reaches the viewport edge while the content stays inside the
 * shared 480px container. Stats collapse into one calm, equal-width strip.
 */
export const SultiGreetingHeader: React.FC<SultiGreetingHeaderProps> = ({
  userName = 'Learner',
  tagline = 'Your multilingual AI communication hub.',
  stats = [],
  tokenBalance,
  tokenPlan,
  tokenLoading = false,
  onOpenTokenStore,
  statsLoading = false,
}) => {
  const firstName = userName.split(' ')[0] || 'Learner';
  const displayTokens = typeof tokenBalance === 'number' ? formatTokens(tokenBalance) : '—';

  const tokenCell = (
    <>
      <span className="flex items-center gap-1.5">
        <Coins className="h-4 w-4 shrink-0 text-brand" aria-hidden />
        {tokenLoading ? (
          <span className="skeleton h-3 w-10" aria-hidden />
        ) : (
          <span className="tabular text-base font-extrabold leading-none text-ink">
            {displayTokens}
          </span>
        )}
        <span
          className="ml-auto flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand"
          aria-hidden
        >
          <Plus className="h-3 w-3" />
        </span>
      </span>
      <span className="mt-1 text-xs font-medium leading-none text-muted">Tokens</span>
    </>
  );

  return (
    <header className="hero-surface relative w-full overflow-hidden border-b border-line/70">
      {/* Ambient light, intentionally low contrast in both themes */}
      <div
        className="pointer-events-none absolute -left-16 -top-20 h-52 w-52 rounded-full bg-brand/10 blur-3xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -right-10 -top-14 h-40 w-40 rounded-full bg-cyan-400/10 blur-3xl"
        aria-hidden
      />

      <div className="sulti-container relative z-10 pb-4 pt-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-brand">
              Sulti AI Hub
            </p>
            <h1 className="mt-1 break-words text-[24px] font-extrabold leading-[1.15] tracking-tight text-ink min-[360px]:text-[26px]">
              Hello, {firstName}! <span className="inline-block animate-wave">👋</span>
            </h1>
            <p className="mt-1 text-[13px] font-medium leading-snug text-muted">{tagline}</p>
          </div>

          <div
            className="mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-brand/20 bg-brand/10 text-brand shadow-[var(--shadow-1)]"
            aria-hidden
          >
            <Sparkles className="h-5 w-5" />
          </div>
        </div>

        {/* ONE single-row stat strip — 3 equal cells */}
        <div className="mt-3.5 grid grid-cols-3 divide-x divide-teal-200/60 dark:divide-teal-500/20 overflow-hidden rounded-2xl border border-teal-200/70 dark:border-teal-500/25 bg-teal-50/70 dark:bg-teal-950/50 shadow-[var(--shadow-1)] backdrop-blur">
          {onOpenTokenStore ? (
            <button
              type="button"
              onClick={onOpenTokenStore}
              aria-label={`AI token balance: ${displayTokens}${tokenPlan ? `, ${tokenPlan} plan` : ''}. Top up tokens.`}
              className="press flex min-h-[54px] flex-col items-stretch justify-center px-3 py-2 text-left transition-colors hover:bg-elevated/60"
            >
              {tokenCell}
            </button>
          ) : (
            <div className="flex min-h-[54px] flex-col items-stretch justify-center px-3 py-2">
              {tokenCell}
            </div>
          )}

          {(stats.length > 0
            ? stats.slice(0, 2)
            : [
                { id: 'chats', emoji: '💬', value: 0, label: 'Chats' },
                { id: 'voice', emoji: '🎙️', value: 0, label: 'Voice sessions' },
              ]
          ).map((stat) => (
            <div
              key={stat.id}
              className="flex min-h-[54px] flex-col items-stretch justify-center px-3 py-2"
            >
              <span className="flex items-center gap-1.5">
                <span className="text-sm leading-none" aria-hidden>
                  {stat.emoji}
                </span>
                {statsLoading ? (
                  <span className="skeleton h-3 w-7" aria-hidden />
                ) : (
                  <span className="tabular text-base font-extrabold leading-none text-ink">
                    {stat.value}
                  </span>
                )}
              </span>
              <span className="mt-1 text-xs font-medium leading-none text-muted">{stat.label}</span>
            </div>
          ))}
        </div>
      </div>
    </header>
  );
};
