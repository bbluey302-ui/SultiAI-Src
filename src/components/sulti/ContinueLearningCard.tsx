import React, { useMemo } from 'react';
import { ChevronRight, History, MessageSquare, Mic, Play } from 'lucide-react';
import { AiConversation, AiVoiceSession } from '../../types/aiHub';
import { resolveCoach } from '../../services/customAgentsService';
import { sounds } from '../../utils/soundEffects';

interface ContinueLearningCardProps {
  recentConversations: AiConversation[];
  recentVoiceSessions: AiVoiceSession[];
  onOpenConversation: (convoId: string) => void;
  onReviewVoiceSession?: (session: AiVoiceSession) => void;
  onBrowseAll?: () => void;
  /** Shows skeleton rows while the hub activity loads */
  loading?: boolean;
}

type RecentKind = 'chat' | 'voice';

interface RecentItem {
  id: string;
  kind: RecentKind;
  title: string;
  meta: string;
  timestamp: number;
  conversation?: AiConversation;
  session?: AiVoiceSession;
}

const RING_RADIUS = 25;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

const formatRelative = (iso?: string) => {
  if (!iso) return '';
  const time = new Date(iso).getTime();
  if (!Number.isFinite(time)) return '';
  const diff = Math.max(0, Date.now() - time);
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return new Date(time).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

const voiceMinutes = (session: AiVoiceSession) =>
  Math.max(1, Math.round((session.durationSeconds || 0) / 60));

/** Compact SVG progress ring used inside the resume card. */
const ProgressRing: React.FC<{ percent: number; accent: RecentKind }> = ({ percent, accent }) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = RING_CIRCUMFERENCE - (clamped / 100) * RING_CIRCUMFERENCE;
  const stroke = accent === 'chat' ? 'var(--accent-primary)' : '#22D3EE';

  return (
    <div className="relative h-14 w-14 shrink-0" aria-hidden>
      <svg viewBox="0 0 64 64" className="h-full w-full -rotate-90">
        <circle
          cx="32"
          cy="32"
          r={RING_RADIUS}
          fill="none"
          strokeWidth="6"
          className="stroke-[var(--border-subtle)]"
        />
        <circle
          cx="32"
          cy="32"
          r={RING_RADIUS}
          fill="none"
          stroke={stroke}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={RING_CIRCUMFERENCE}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
        />
      </svg>
      <span className="tabular absolute inset-0 flex items-center justify-center text-xs font-extrabold text-ink">
        {Math.round(clamped)}%
      </span>
    </div>
  );
};

/**
 * "Continue Learning" resume card plus a deduplicated, fixed-width recent
 * strip. One primary action stays above the fold; older activity scrolls.
 */
export const ContinueLearningCard: React.FC<ContinueLearningCardProps> = ({
  recentConversations,
  recentVoiceSessions,
  onOpenConversation,
  onReviewVoiceSession,
  onBrowseAll,
  loading = false,
}) => {
  const { primary, recent } = useMemo(() => {
    const items: RecentItem[] = [
      ...recentConversations.map((conversation) => ({
        id: conversation.id,
        kind: 'chat' as const,
        title: conversation.scenarioTitle || conversation.title,
        meta: `${conversation.messageCount} message${
          conversation.messageCount === 1 ? '' : 's'
        } · ${formatRelative(conversation.updatedAt)}`,
        timestamp: new Date(conversation.updatedAt).getTime() || 0,
        conversation,
      })),
      ...recentVoiceSessions.map((session) => ({
        id: session.id,
        kind: 'voice' as const,
        title:
          session.scenarioTitle ||
          `Voice with ${resolveCoach(session.agentId)?.name || 'your coach'}`,
        meta: `${voiceMinutes(session)} min · ${Math.round(
          session.speechScoreAverage || 0
        )}% clarity`,
        timestamp: new Date(session.startedAt).getTime() || 0,
        session,
      })),
    ]
      .filter((item) => item.timestamp > 0)
      .sort((a, b) => b.timestamp - a.timestamp);

    const seenIds = new Set<string>();
    const seenTitles = new Set<string>();
    const deduped = items.filter((item) => {
      const titleKey = `${item.kind}:${item.title.trim().toLowerCase()}`;
      if (seenIds.has(item.id) || seenTitles.has(titleKey)) return false;
      seenIds.add(item.id);
      seenTitles.add(titleKey);
      return true;
    });

    return { primary: deduped[0] ?? null, recent: deduped.slice(1, 7) };
  }, [recentConversations, recentVoiceSessions]);

  const percent = !primary
    ? 0
    : primary.kind === 'chat'
      ? Math.min(92, 25 + (primary.conversation?.messageCount ?? 0) * 6)
      : Math.min(95, Math.round(primary.session?.speechScoreAverage || 30));

  const openPrimary = () => {
    if (!primary) return;
    sounds.playTap();
    if (primary.kind === 'chat' && primary.conversation) {
      onOpenConversation(primary.conversation.id);
    } else if (primary.session && onReviewVoiceSession) {
      onReviewVoiceSession(primary.session);
    }
  };

  const openRecent = (item: RecentItem) => {
    sounds.playTap();
    if (item.kind === 'chat' && item.conversation) {
      onOpenConversation(item.conversation.id);
    } else if (item.session && onReviewVoiceSession) {
      onReviewVoiceSession(item.session);
    }
  };

  return (
    <section className="space-y-3" aria-labelledby="continue-learning-heading">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand">
            <History className="h-4 w-4" aria-hidden />
          </span>
          <h2
            id="continue-learning-heading"
            className="truncate text-base font-extrabold tracking-tight text-ink"
          >
            Continue learning
          </h2>
        </div>

        {primary && onBrowseAll && (
          <button
            type="button"
            onClick={() => {
              sounds.playTap();
              onBrowseAll();
            }}
            className="press flex min-h-11 shrink-0 items-center gap-0.5 rounded-[var(--radius-12)] px-2 text-xs font-bold text-brand transition-colors hover:bg-brand-soft"
          >
            <span>View all</span>
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
        )}
      </div>

      {loading ? (
        <>
          <div className="rounded-2xl border border-teal-200/70 dark:border-teal-500/20 bg-gradient-to-br from-teal-50/90 via-white to-cyan-50/60 dark:from-teal-950/30 dark:via-[#1B3242] dark:to-cyan-950/20 shadow-2xs flex min-h-[92px] items-center gap-3 p-3.5">
            <div className="skeleton h-14 w-14 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="skeleton h-3 w-24" />
              <div className="skeleton h-4 w-4/5" />
              <div className="skeleton h-3 w-2/3" />
            </div>
            <div className="skeleton h-11 w-11 shrink-0 rounded-full" />
          </div>
          <div className="flex gap-2 overflow-hidden pb-1">
            {[0, 1, 2].map((index) => (
              <div
                key={index}
                className="rounded-2xl border border-teal-200/70 dark:border-teal-500/20 bg-gradient-to-br from-teal-50/90 via-white to-cyan-50/60 dark:from-teal-950/30 dark:via-[#1B3242] dark:to-cyan-950/20 shadow-2xs h-[112px] w-[160px] shrink-0 p-3"
              >
                <div className="skeleton h-3 w-14" />
                <div className="skeleton mt-2 h-4 w-4/5" />
                <div className="skeleton mt-2 h-3 w-2/3" />
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          {/* Primary resume card */}
          <button
            type="button"
            onClick={openPrimary}
            disabled={!primary}
            aria-label={
              primary ? `Resume ${primary.title}. ${primary.meta}` : 'No recent Sulti activity yet'
            }
            className={`rounded-2xl border border-teal-200/70 dark:border-teal-500/20 bg-gradient-to-br from-teal-50/90 via-white to-cyan-50/60 dark:from-teal-950/30 dark:via-[#1B3242] dark:to-cyan-950/20 shadow-2xs press flex w-full items-center gap-3.5 p-4 text-left ${
              primary ? 'cursor-pointer hover:border-brand/40' : 'cursor-default opacity-90'
            }`}
          >
            <ProgressRing percent={percent} accent={primary?.kind ?? 'chat'} />

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${
                    primary?.kind === 'voice'
                      ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                      : 'bg-brand-soft text-brand'
                  }`}
                  aria-hidden
                >
                  {primary?.kind === 'voice' ? (
                    <Mic className="h-3 w-3" />
                  ) : (
                    <MessageSquare className="h-3 w-3" />
                  )}
                </span>
                <span className="text-xs font-semibold text-muted">
                  {primary
                    ? primary.kind === 'voice'
                      ? 'Last voice session'
                      : 'Last conversation'
                    : 'Your journey'}
                </span>
              </div>

              <h3 className="mt-1 line-clamp-2 text-base font-extrabold leading-snug text-ink">
                {primary ? primary.title : 'Start your first Sulti session'}
              </h3>
              <p className="mt-0.5 line-clamp-1 text-xs text-muted">
                {primary ? primary.meta : 'Your progress and streaks will appear here.'}
              </p>
            </div>

            {primary && (
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
                  primary.kind === 'voice' ? 'bg-cyan-700 text-on-brand' : 'bg-brand text-on-brand'
                }`}
                aria-hidden
              >
                <Play className="h-4 w-4 fill-current" />
              </span>
            )}
          </button>

          {/* Deduplicated recent activity — fixed-width, horizontally scrollable */}
          {recent.length > 0 && (
            <div className="-mx-1 flex snap-x snap-mandatory gap-2 overflow-x-auto px-1 pb-1 scrollbar-none">
              {recent.map((item) => (
                <button
                  key={`${item.kind}-${item.id}`}
                  type="button"
                  onClick={() => openRecent(item)}
                  title={`${item.title} — ${item.meta}`}
                  className="rounded-2xl border border-teal-200/70 dark:border-teal-500/20 bg-gradient-to-br from-teal-50/90 via-white to-cyan-50/60 dark:from-teal-950/30 dark:via-[#1B3242] dark:to-cyan-950/20 shadow-2xs press flex h-[112px] w-[164px] shrink-0 snap-start flex-col items-start p-3 text-left hover:border-brand/40"
                >
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-muted">
                    {item.kind === 'voice' ? (
                      <Mic className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" aria-hidden />
                    ) : (
                      <MessageSquare className="h-3.5 w-3.5 text-brand" aria-hidden />
                    )}
                    {item.kind === 'voice' ? 'Voice' : 'Chat'}
                  </span>
                  <span className="mt-1 line-clamp-2 w-full text-sm font-bold leading-snug text-ink">
                    {item.title}
                  </span>
                  <span className="mt-auto line-clamp-1 w-full text-xs text-muted">
                    {item.meta}
                  </span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
};
