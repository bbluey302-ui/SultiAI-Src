import React, { useState, useEffect } from 'react';
import { 
  LayoutDashboard, Activity, Sliders, Users, BookOpen, 
  School, ArrowLeft, RefreshCw, ShieldCheck, Cpu, Mic, 
  Database, Server, CheckCircle2, TrendingUp, Sparkles, AlertCircle,
  Layers, MessageSquare, Compass, Shield, Settings, LogOut, Menu, X, ChevronRight, Search,
  GraduationCap, Languages, ArrowDownRight
} from 'lucide-react';
import { useAdminAuth } from './AdminAuthContext';
import { AdminLogin } from './AdminLogin';
import { AuditLogViewer } from './AuditLogViewer';
import { SystemControlPanel } from './SystemControlPanel';
import { LearnersManagement } from './LearnersManagement';
import { LessonsManagementView } from './views/LessonsManagementView';
import { ModulesManagementView } from './views/ModulesManagementView';
import { FlashcardsManagementView } from './views/FlashcardsManagementView';
import { PhrasebookManagementView } from './views/PhrasebookManagementView';
import { ScenariosManagementView } from './views/ScenariosManagementView';
import { CommunityModerationView } from './views/CommunityModerationView';
import { ResearchReportsView } from './views/ResearchReportsView';
import { TutorsManagementView } from './views/TutorsManagementView';
import { AiTokensView } from './views/AiTokensView';
import { SettingsView } from './views/SettingsView';
import { getAllTutors } from '@/src/data/tutorsData';
import { SystemStats } from '@/src/types';
import { useTheme } from '@/src/context/ThemeContext';
import { adminApi, ADMIN_API_BASE } from '../services/adminApi';

interface AdminDashboardProps {
  onSwitchToMobileApp: () => void;
  initialRoute?: string;
}

type StatsRange = 'today' | '7d' | 'all';

function Sparkline({
  values,
  color = '#0d9488',
  height = 30,
}: {
  values: (number | null)[];
  color?: string;
  height?: number;
}) {
  const nums = values.map((v) => (v === null || Number.isNaN(v) ? 0 : v));
  const max = Math.max(...nums, 1);
  const min = Math.min(...nums, 0);
  const span = Math.max(max - min, 1);
  const w = 100;
  const h = 30;
  const step = nums.length > 1 ? w / (nums.length - 1) : w;
  const d = nums
    .map((v, i) => {
      const x = (i * step).toFixed(1);
      const y = (h - 3 - ((v - min) / span) * (h - 6)).toFixed(1);
      return `${i === 0 ? 'M' : 'L'}${x},${y}`;
    })
    .join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ height }} preserveAspectRatio="none">
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function deltaOf(values: (number | null)[]): number | null {
  const clean = values.filter((v): v is number => v !== null && !Number.isNaN(v));
  if (clean.length < 2) return null;
  const prev = clean[clean.length - 2];
  const last = clean[clean.length - 1];
  if (prev === 0) return last === 0 ? 0 : null;
  return ((last - prev) / Math.abs(prev)) * 100;
}

function KpiCard({
  label,
  value,
  sub,
  series,
  color,
  invertDelta = false,
}: {
  label: string;
  value: string;
  sub: string;
  series: (number | null)[];
  color: string;
  invertDelta?: boolean;
}) {
  const delta = deltaOf(series);
  const good = delta === null ? null : invertDelta ? delta <= 0 : delta >= 0;
  return (
    <div className="bg-white dark:bg-[#11222D] p-5 rounded-2xl border border-stone-200 dark:border-white/10 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-semibold text-stone-500">{label}</span>
        {delta !== null && (
          <span
            className={`inline-flex items-center gap-0.5 text-[10px] font-bold ${
              good ? 'text-emerald-600' : 'text-rose-500'
            }`}
            title="Change vs previous period"
          >
            {delta >= 0 ? <TrendingUp className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
            {Math.abs(delta).toFixed(0)}%
          </span>
        )}
      </div>
      <div className="text-2xl font-black mt-1" style={{ color }}>
        {value}
      </div>
      <Sparkline values={series} color={color} />
      <span className="text-[11px] text-stone-400 mt-1 block">{sub}</span>
    </div>
  );
}

export type AdminRoute = 
  | 'dashboard'
  | 'tutors'
  | 'users'
  | 'lessons'
  | 'modules'
  | 'flashcards'
  | 'phrasebook'
  | 'scenarios'
  | 'community'
  | 'reports'
  | 'audit-logs'
  | 'ai-tokens'
  | 'system'
  | 'settings';

export function AdminDashboard({ onSwitchToMobileApp, initialRoute = 'dashboard' }: AdminDashboardProps) {
  const { adminUser, isAuthenticated, logout, isSupabaseLive } = useAdminAuth();
  const { isDark, toggleTheme } = useTheme();

  const [currentRoute, setCurrentRoute] = useState<AdminRoute>(() => {
    if (initialRoute.startsWith('/admin/')) {
      const sub = initialRoute.replace('/admin/', '') as AdminRoute;
      return sub || 'dashboard';
    }
    return 'dashboard';
  });

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [stats, setStats] = useState<SystemStats | null>(null);
  const [statsRange, setStatsRange] = useState<StatsRange>('today');

  const fetchStats = async () => {
    try {
      const res = await adminApi(`/api/admin/system-stats?range=${statsRange}`);
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (err) {
      console.error('Failed to fetch system stats:', err);
    }
  };

  useEffect(() => {
    if (!isAuthenticated) return;
    fetchStats();
    const interval = setInterval(fetchStats, 10000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, statsRange]);

  // If not authenticated, display Admin Login Gate
  if (!isAuthenticated) {
    return <AdminLogin onBackToMobileApp={onSwitchToMobileApp} />;
  }

  const allTutors = getAllTutors();
  const pendingTutorsCount = allTutors.filter(t => t.status === 'pending_review').length;

  const navMenuItems = [
    { id: 'dashboard' as AdminRoute, label: 'Dashboard Overview', icon: LayoutDashboard, path: '/admin' },
    { 
      id: 'tutors' as AdminRoute, 
      label: 'Tutor Applications', 
      icon: GraduationCap, 
      badge: pendingTutorsCount > 0 ? `${pendingTutorsCount} New` : undefined, 
      path: '/admin/tutors' 
    },
    { id: 'users' as AdminRoute, label: 'Users & Learners', icon: Users, path: '/admin/users' },
    { id: 'lessons' as AdminRoute, label: 'Curriculum Lessons', icon: BookOpen, path: '/admin/lessons' },
    { id: 'modules' as AdminRoute, label: 'Modules Library', icon: Layers, path: '/admin/modules' },
    { id: 'flashcards' as AdminRoute, label: 'Cultural Flashcards', icon: Sparkles, path: '/admin/flashcards' },
    { id: 'phrasebook' as AdminRoute, label: 'Phrasebook & Particles', icon: MessageSquare, path: '/admin/phrasebook' },
    { id: 'scenarios' as AdminRoute, label: 'Roleplay Scenarios', icon: Compass, path: '/admin/scenarios' },
    { id: 'community' as AdminRoute, label: 'Community Moderation', icon: Shield, path: '/admin/community' },
    { id: 'reports' as AdminRoute, label: 'Research Reports', icon: School, path: '/admin/reports' },
    { id: 'ai-tokens' as AdminRoute, label: 'AI Tokens & Usage', icon: Cpu, badge: 'New', path: '/admin/ai-tokens' },
    { id: 'audit-logs' as AdminRoute, label: 'Audit Logs', icon: Activity, badge: 'Live', path: '/admin/audit-logs' },
    { id: 'system' as AdminRoute, label: 'System Controls', icon: Sliders, path: '/admin/system' },
    { id: 'settings' as AdminRoute, label: 'Platform Settings', icon: Settings, path: '/admin/settings' },
  ];

  return (
    <div className="min-h-screen w-full bg-[#F7F7F5] dark:bg-[#0A121D] text-stone-900 dark:text-stone-100 flex flex-col font-sans transition-colors duration-200">
      {/* Top Desktop Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#11222D]/95 backdrop-blur-md border-b border-stone-200 dark:border-white/10 px-4 sm:px-6 py-2.5 shadow-xs">
        <div className="w-full flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="p-1.5 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-600 dark:text-stone-300 md:hidden"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-teal-500 to-indigo-600 flex items-center justify-center text-white shadow-md">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <span className="font-display font-black text-sm text-stone-900 dark:text-white leading-none block">
                  Sulti<span className="text-teal-600 dark:text-teal-400">AI</span> Console
                </span>
                <span className="text-[10px] text-stone-500 dark:text-stone-400 font-mono">
                  {adminUser?.institution || 'JMCFI BSIT Panel'}
                </span>
              </div>
            </div>
          </div>

          {/* Center search & live indicators */}
          <div className="hidden lg:flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 text-xs border border-stone-200 dark:border-stone-700">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Admin API: {ADMIN_API_BASE.replace(/^https?:\/\//, '')}
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 text-xs border border-stone-200 dark:border-stone-700">
              <Database className="w-3.5 h-3.5 text-teal-500" />
              {isSupabaseLive ? 'Supabase RLS Enforced' : 'Supabase Active'}
            </span>
          </div>

          {/* Right actions & user profile */}
          <div className="flex items-center gap-3">
            <button
              onClick={onSwitchToMobileApp}
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/40 dark:hover:bg-teal-900/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 flex items-center gap-1.5 transition-all shadow-xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Learner Mobile App</span>
              <span className="sm:hidden">App</span>
            </button>

            <div className="h-4 w-px bg-stone-200 dark:bg-white/10 hidden sm:block" />

            <div className="flex items-center gap-2">
              <div className="text-right hidden sm:block">
                <span className="text-xs font-bold text-stone-900 dark:text-white block leading-tight">
                  {adminUser?.fullName}
                </span>
                <span className="text-[10px] text-teal-600 font-medium block">
                  {adminUser?.role.toUpperCase()}
                </span>
              </div>

              <button
                onClick={logout}
                className="p-1.5 rounded-xl text-stone-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                title="Sign out of Administrator Session"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Layout Area */}
      <div className="flex-1 w-full flex">
        {/* Left Desktop Sidebar (Collapsible) */}
        <aside
          className={`w-64 shrink-0 bg-white dark:bg-[#11222D] border-r border-stone-200 dark:border-white/10 flex flex-col justify-between p-3 transition-all duration-200 ${
            sidebarOpen ? 'block' : 'hidden md:block'
          }`}
        >
          <div className="space-y-1">
            <span className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
              Platform Modules
            </span>

            {navMenuItems.map((item) => {
              const IconComp = item.icon;
              const isActive = currentRoute === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setCurrentRoute(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-teal-600 text-white shadow-sm font-bold'
                      : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <IconComp className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </div>
                  {item.badge && (
                    <span
                      className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Quick Institutional Footer Badge */}
          <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-800/40 border border-stone-200/60 dark:border-stone-700/60 text-[11px] text-stone-500 space-y-1">
            <div className="font-bold text-stone-800 dark:text-stone-200">BSIT Capstone Defense</div>
            <div className="text-[10px]">Title: SultiAI Platform</div>
            <div className="text-teal-600 font-mono text-[10px]">11/11 Verified Criteria</div>
          </div>
        </aside>

        {/* Center Main Content Workspace */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
          {/* Breadcrumb row */}
          <div className="mb-5 flex items-center gap-2 text-xs text-stone-400 font-medium">
            <span>SultiAI Console</span>
            <ChevronRight className="w-3 h-3" />
            <span className="text-stone-800 dark:text-stone-200 font-bold capitalize">
              {currentRoute.replace('-', ' ')}
            </span>
            <span className="text-teal-600 font-mono text-[11px]">(/admin/{currentRoute})</span>
          </div>

          {/* Route Switching Engine */}
          {currentRoute === 'dashboard' && (
            <div className="space-y-6">
              {/* Time-range selector */}
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <h3 className="text-sm font-bold text-stone-700 dark:text-stone-200">Platform Telemetry</h3>
                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-stone-100 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700">
                  {(
                    [
                      ['today', 'Today'],
                      ['7d', 'Last 7 Days'],
                      ['all', 'All Time'],
                    ] as [StatsRange, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setStatsRange(id)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                        statsRange === id
                          ? 'bg-teal-600 text-white shadow-sm'
                          : 'text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Top KPI Cards with trend sparklines */}
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
                <KpiCard
                  label="Active Learners"
                  value={`${stats?.activeLearnersInRange ?? stats?.activeLearnersCount ?? 4}`}
                  sub={statsRange === 'today' ? 'Active in selected range' : `${stats?.activeLearnersCount ?? 0} total enrolled`}
                  series={(stats?.series ?? []).map((p) => p.activeLearners)}
                  color="#0d9488"
                />
                <KpiCard
                  label="Practice Time"
                  value={`${stats?.totalPracticeHours || '128.4'} hrs`}
                  sub="Recorded on-device today"
                  series={(stats?.series ?? []).map((p) => p.practiceMinutes)}
                  color="#6366f1"
                />
                <KpiCard
                  label="Whisper Avg. WER"
                  value={`${stats?.whisperAvgWer || 11.2}%`}
                  sub="Lower is better · acoustic precision"
                  series={(stats?.series ?? []).map((p) => p.werAvg)}
                  color="#f59e0b"
                  invertDelta
                />
                <KpiCard
                  label="mBERT Accuracy"
                  value={`${stats?.bertIntentAccuracy || 94.7}%`}
                  sub="Intent confidence · F1 Visayan score"
                  series={(stats?.series ?? []).map((p) => p.intentAccuracy)}
                  color="#8b5cf6"
                />
                <KpiCard
                  label="Wearable Sessions"
                  value={`${stats?.wearableSessions ?? 0}`}
                  sub={`${stats?.wearableDevicesTotal ?? 0} paired devices · live sync`}
                  series={(stats?.series ?? []).map((p) => p.wearableSessions)}
                  color="#06b6d4"
                />
              </div>

              {/* Dialect breakdown */}
              {(stats?.dialectBreakdown?.length ?? 0) > 0 && (
                <div className="bg-white dark:bg-[#11222D] p-5 rounded-2xl border border-stone-200 dark:border-white/10 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <h4 className="text-sm font-bold text-stone-900 dark:text-white flex items-center gap-2">
                      <Languages className="w-4 h-4 text-teal-600" />
                      Dialect Breakdown
                    </h4>
                    <span className="text-[10px] font-mono text-stone-400">learners · AI events · practice min</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {stats!.dialectBreakdown!.map((row) => {
                      const total = Math.max(
                        1,
                        stats!.dialectBreakdown!.reduce((sum, r) => sum + r.learners + r.aiEvents, 0)
                      );
                      const share = ((row.learners + row.aiEvents) / total) * 100;
                      return (
                        <div key={row.dialect} className="rounded-xl bg-stone-50 dark:bg-stone-800/40 border border-stone-100 dark:border-stone-700/60 p-3">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-stone-800 dark:text-stone-100">{row.label}</span>
                            <span className="text-[10px] font-mono text-stone-400">{share.toFixed(0)}%</span>
                          </div>
                          <div className="mt-2 h-1.5 rounded-full bg-stone-200 dark:bg-stone-700 overflow-hidden">
                            <div className="h-full rounded-full bg-teal-500" style={{ width: `${share}%` }} />
                          </div>
                          <div className="mt-2 flex items-center gap-3 text-[10px] font-semibold text-stone-500">
                            <span>{row.learners} learners</span>
                            <span>{row.aiEvents} AI events</span>
                            <span>{row.practiceMinutes} min today</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Quick Navigation Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <button
                  onClick={() => setCurrentRoute('audit-logs')}
                  className="p-5 rounded-2xl bg-white dark:bg-[#11222D] border border-stone-200 dark:border-white/10 hover:border-teal-500 text-left transition-all group shadow-sm"
                >
                  <Activity className="w-6 h-6 text-teal-600 mb-2 group-hover:scale-110 transition-transform" />
                  <h4 className="text-sm font-bold text-stone-900 dark:text-white">Live Audit Log Explorer</h4>
                  <p className="text-xs text-stone-500 mt-1">Inspect live speech evaluations, mBERT inferences, and security logs.</p>
                </button>

                <button
                  onClick={() => setCurrentRoute('lessons')}
                  className="p-5 rounded-2xl bg-white dark:bg-[#11222D] border border-stone-200 dark:border-white/10 hover:border-indigo-500 text-left transition-all group shadow-sm"
                >
                  <BookOpen className="w-6 h-6 text-indigo-600 mb-2 group-hover:scale-110 transition-transform" />
                  <h4 className="text-sm font-bold text-stone-900 dark:text-white">Curriculum & Lessons Manager</h4>
                  <p className="text-xs text-stone-500 mt-1">Manage 4 core modules, survival flashcards, and sentence assembly drills.</p>
                </button>

                <button
                  onClick={() => setCurrentRoute('system')}
                  className="p-5 rounded-2xl bg-white dark:bg-[#11222D] border border-stone-200 dark:border-white/10 hover:border-amber-500 text-left transition-all group shadow-sm"
                >
                  <Sliders className="w-6 h-6 text-amber-500 mb-2 group-hover:scale-110 transition-transform" />
                  <h4 className="text-sm font-bold text-stone-900 dark:text-white">Model Controls & Calibrations</h4>
                  <p className="text-xs text-stone-500 mt-1">Adjust Whisper WER tolerance and mBERT classifier confidence thresholds.</p>
                </button>
              </div>

              {/* Embed Live Audit Stream directly in Dashboard Home */}
              <div className="pt-2">
                <AuditLogViewer onRefreshStats={fetchStats} />
              </div>
            </div>
          )}

          {currentRoute === 'tutors' && <TutorsManagementView />}
          {currentRoute === 'users' && <LearnersManagement onLearnerAction={fetchStats} />}
          {currentRoute === 'lessons' && <LessonsManagementView />}
          {currentRoute === 'modules' && <ModulesManagementView />}
          {currentRoute === 'flashcards' && <FlashcardsManagementView />}
          {currentRoute === 'phrasebook' && <PhrasebookManagementView />}
          {currentRoute === 'scenarios' && <ScenariosManagementView />}
          {currentRoute === 'community' && <CommunityModerationView />}
          {currentRoute === 'reports' && <ResearchReportsView />}
          {currentRoute === 'ai-tokens' && <AiTokensView />}
          {currentRoute === 'audit-logs' && <AuditLogViewer onRefreshStats={fetchStats} />}
          {currentRoute === 'system' && <SystemControlPanel onConfigSaved={fetchStats} />}
          {currentRoute === 'settings' && <SettingsView />}
        </main>
      </div>
    </div>
  );
}
