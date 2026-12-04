'use client';

import Link from 'next/link';
import { BarChart, LineChart, chartColor } from '@/components/ChartCard';
import { PageHeader } from '@/components/PageHeader';
import { ProgressBar } from '@/components/ProgressRing';
import { StatCard } from '@/components/StatCard';
import { Stagger, StaggerItem } from '@/components/motion';
import { SultiOrb } from '@/components/sulti/SultiOrb';
import type { SultiState } from '@/components/sulti/SultiOrb';
import {
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  LoadingState,
  SectionLabel,
  StatusBadge,
} from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { OverviewStats, SystemHealth } from '@/types';

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function pct(part: number, whole: number): number {
  if (!whole) return 0;
  return Math.round((part / whole) * 100);
}

/** True when a series has at least one non-zero point. */
function hasActivity(data: { value: number }[]): boolean {
  return data.some((d) => d.value > 0);
}

type Service = { label: string; value: string; ok: boolean; unknown?: boolean };

function services(health: SystemHealth): Service[] {
  return [
    { label: 'Supabase', value: health.db, ok: health.db === 'connected' },
    { label: 'Admin API', value: health.api, ok: health.api === 'up' },
    {
      label: 'Groq AI',
      value: health.groq,
      ok: health.groq === 'configured',
      unknown: health.groq === 'unknown',
    },
    {
      label: 'Whisper speech',
      value: health.whisper,
      ok: health.whisper === 'configured',
      unknown: health.whisper === 'unknown',
    },
    {
      label: 'Storage',
      value: health.storage,
      ok: health.storage === 'up',
      unknown: health.storage === 'unknown',
    },
  ];
}

/**
 * Derives the single most useful next action from real platform state rather
 * than presenting a fixed pitch. Falls back to the AI console when everything
 * is nominal, so the hero always points somewhere.
 */
function brief(health: SystemHealth, stats: OverviewStats) {
  const svcs = services(health);
  const broken = svcs.filter((s) => !s.ok && !s.unknown);
  const unverified = svcs.filter((s) => s.unknown);
  const attention = broken.length + unverified.length;

  if (health.status === 'down' || broken.length >= 3) {
    return {
      state: 'offline' as SultiState,
      headline: `${broken.length} service${broken.length === 1 ? '' : 's'} offline`,
      body: 'Core platform services are not responding. Learner sessions will fail until this is resolved.',
      action: { href: '/admin/settings', label: 'Open settings' },
    };
  }

  if (health.status === 'degraded' || attention > 0) {
    const names = [...broken, ...unverified].map((s) => s.label);
    const onlyUnknown = broken.length === 0;
    return {
      state: 'thinking' as SultiState,
      headline: onlyUnknown
        ? `${unverified.length} service${unverified.length === 1 ? '' : 's'} not verified`
        : `${attention} service${attention === 1 ? '' : 's'} need attention`,
      body: onlyUnknown
        ? `${names.join(
            ', '
          )} cannot be verified from the admin console. The AI Usage page shows the real request volume these providers serve.`
        : `${names.join(', ')} ${
            attention === 1 ? 'is' : 'are'
          } not reporting healthy. Everything else is operating normally.`,
      action: { href: '/admin/ai', label: 'Review AI services' },
    };
  }

  if (stats.communityReports > 0) {
    return {
      state: 'listening' as SultiState,
      headline: `${stats.communityReports} community report${
        stats.communityReports === 1 ? '' : 's'
      } waiting`,
      body: 'Learners have flagged posts for moderation. Triage the queue before the backlog grows.',
      action: { href: '/admin/community', label: 'Open reports' },
    };
  }

  return {
    state: 'idle' as SultiState,
    headline: 'All systems nominal',
    body: 'Every service is reporting healthy and the community queue is clear. Platform activity is steady.',
    action: { href: '/admin/ai', label: 'Review AI usage' },
  };
}

export default function AdminDashboardPage() {
  const { data, loading, error, reload } = useAsync(() => api.getOverview(), []);
  // Health is fetched separately so a database failure degrades the status
  // strip instead of blanking the whole dashboard.
  const { data: health } = useAsync(() => api.getHealth(), []);
  const session = useSession();

  if (loading) return <LoadingState label="Loading dashboard..." />;
  if (error || !data)
    return <ErrorState message={error ?? 'Failed to load dashboard'} onRetry={reload} />;

  const { stats, weeklyActive, lessonsTrend, aiTrend } = data;
  // If the health probe itself fails, fall back to a conservative unknown state
  // rather than the previous always-green defaults.
  const healthData: SystemHealth = health ?? {
    status: 'degraded',
    db: 'error',
    api: 'down',
    groq: 'unknown',
    whisper: 'unknown',
    storage: 'unknown',
    latencyMs: null,
    lastSuccessfulCheck: null,
    lastChecked: new Date().toISOString(),
  };
  const attention = brief(healthData, stats);
  const failureRate = pct(stats.aiFailedRequests, stats.aiRequests);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Overview"
        title={session ? `${greeting()}, ${session.name.split(' ')[0]}` : greeting()}
        description="Platform health, learner activity, and AI traffic at a glance."
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={healthData.status} label={`Platform ${healthData.status}`} />
            <span className="text-xs text-ink-faint tabular-nums">
              Checked {new Date(healthData.lastChecked).toLocaleTimeString()}
            </span>
          </div>
        }
      />

      {/* Compact system health strip — dot + label + status per service. */}
      <Card className="p-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {services(healthData).map((s) => (
            <div key={s.label} className="flex min-w-0 items-center gap-1.5">
              <span
                aria-hidden="true"
                title={s.unknown ? 'Not checked' : undefined}
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  s.ok ? 'bg-success-fill' : s.unknown ? 'bg-ink-faint' : 'bg-danger-fill'
                }`}
              />
              <span className="min-w-0 truncate text-[11px] font-medium text-ink-faint">
                {s.label}
              </span>
              <span
                className={`ml-auto shrink-0 text-[11px] font-semibold capitalize ${
                  s.ok ? 'text-success' : s.unknown ? 'text-ink-faint' : 'text-danger'
                }`}
              >
                {s.unknown ? 'Not checked' : s.value.replace(/_/g, ' ')}
              </span>
            </div>
          ))}
        </div>
      </Card>

      {/* The one thing to act on, given the most prominent surface on the page. */}
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <SultiOrb state={attention.state} size="md" showLabel={false} className="shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold tracking-[0.08em] text-brand-ink uppercase">
                Right now
              </p>
              <h2 className="mt-1 text-base font-semibold tracking-tight text-ink">
                {attention.headline}
              </h2>
              <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-ink-soft">
                {attention.body}
              </p>
            </div>
          </div>

          <Link
            href={attention.action.href}
            className="press w-full shrink-0 rounded-control bg-brand-solid px-3.5 py-2 text-center text-[13px] font-semibold whitespace-nowrap text-on-brand hover:bg-brand-hover sm:w-auto"
          >
            {attention.action.label} →
          </Link>
        </div>
      </Card>

      {/* Primary figures */}
      <Stagger className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" step={0.05}>
        <StaggerItem index={0}>
          <StatCard
            label="Total users"
            value={stats.totalUsers.toLocaleString()}
            delta={`${stats.activeToday.toLocaleString()} active today`}
            tone="brand"
            icon="◎"
          />
        </StaggerItem>
        <StaggerItem index={1}>
          <StatCard
            label="Active this week"
            value={stats.weeklyActive.toLocaleString()}
            delta={`${pct(stats.weeklyActive, stats.totalUsers)}% of all users`}
            tone="green"
            icon="◷"
            spark={weeklyActive.map((d) => d.value)}
          />
        </StaggerItem>
        <StaggerItem index={2}>
          <StatCard
            label="Lessons completed"
            value={stats.lessonsCompleted.toLocaleString()}
            delta={`${pct(stats.weeklyActive, stats.totalUsers)}% weekly return rate`}
            tone="amber"
            icon="▤"
            spark={lessonsTrend.map((d) => d.value)}
          />
        </StaggerItem>
        <StaggerItem index={3}>
          <StatCard
            label="AI requests"
            value={stats.aiRequests.toLocaleString()}
            delta={
              failureRate > 0
                ? `${stats.aiFailedRequests.toLocaleString()} failed · ${failureRate}%`
                : 'No failures recorded'
            }
            tone={failureRate > 5 ? 'red' : 'violet'}
            icon="✦"
            spark={aiTrend.map((d) => d.value)}
          />
        </StaggerItem>
      </Stagger>

      {/* Trends */}
      <section className="space-y-3">
        <SectionLabel>Activity</SectionLabel>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="min-w-0">
            <CardHeader title="Weekly active users" subtitle="Last 7 days" />
            <div className="w-full min-w-0 px-4 pt-4 pb-4">
              {hasActivity(weeklyActive) ? (
                <BarChart data={weeklyActive} color={chartColor(0)} />
              ) : (
                <EmptyState title="No activity yet" description="Weekly active user data will appear here once learners start practicing." />
              )}
            </div>
          </Card>
          <Card className="min-w-0">
            <CardHeader title="Lessons completed" subtitle="Last 7 days" />
            <div className="w-full min-w-0 px-4 pt-4 pb-4">
              {hasActivity(lessonsTrend) ? (
                <BarChart data={lessonsTrend} color={chartColor(1)} />
              ) : (
                <EmptyState title="No lessons completed yet" description="Completed lessons will chart here as learners progress." />
              )}
            </div>
          </Card>
        </div>

        <Card className="min-w-0">
          <CardHeader title="AI request volume" subtitle="Last 7 days" />
          <div className="w-full min-w-0 px-4 pt-4 pb-4">
            {hasActivity(aiTrend) ? (
              <LineChart data={aiTrend} color={chartColor(3)} gradientId="ai-trend" />
            ) : (
              <EmptyState title="No AI requests yet" description="Request volume from Sulti AI features will chart here." />
            )}
          </div>
        </Card>
      </section>

      {/* Supporting figures */}
      <section className="space-y-3">
        <SectionLabel>Learning health</SectionLabel>
        <Stagger className="grid gap-3 lg:grid-cols-3" step={0.05}>
          <StaggerItem index={0}>
            <Card className="p-4">
              <p className="text-xs font-medium text-ink-faint">Monthly active</p>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-ink">
                {stats.monthlyActive.toLocaleString()}
              </p>
              <div className="mt-3">
                <ProgressBar
                  value={pct(stats.monthlyActive, stats.totalUsers)}
                  label="Monthly active as a share of all users"
                />
              </div>
              <p className="mt-2 text-xs text-ink-faint tabular-nums">
                {pct(stats.monthlyActive, stats.totalUsers)}% of registered users
              </p>
            </Card>
          </StaggerItem>

          <StaggerItem index={1}>
            <Card className="p-4">
              <p className="text-xs font-medium text-ink-faint">Average XP per user</p>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-ink">
                {stats.avgXpPerUser.toLocaleString()}
              </p>
              <p className="mt-3 text-xs text-ink-faint">Lifetime average across the platform</p>
            </Card>
          </StaggerItem>

          <StaggerItem index={2}>
            <Card className="p-4">
              <p className="text-xs font-medium text-ink-faint">Average session</p>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-ink">
                {stats.avgSessionMinutes} min
              </p>
              <p className="mt-3 text-xs text-ink-faint">
                Longest streak on record: {stats.streakDays} days
              </p>
            </Card>
          </StaggerItem>
        </Stagger>
      </section>
    </div>
  );
}
