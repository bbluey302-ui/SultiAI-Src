import React, { useEffect, useState } from 'react';
import {
  User,
  Award,
  BookOpen,
  Mic,
  Flame,
  CheckCircle2,
  Shield,
  Settings,
  ChevronRight,
  BarChart2,
  Gem,
  Heart,
  Trophy,
  Sparkles,
  Check,
  Copy,
  Volume2,
  ShieldCheck,
  Activity,
  ArrowUpRight,
  Sun,
  Edit3,
  Camera,
  Sliders,
  Bell,
  Lock,
  HelpCircle,
  LogOut,
  ArrowRight,
  Compass,
  MessageSquare,
  Zap,
  Trash2,
  AlertTriangle,
  ExternalLink,
  Upload,
} from 'lucide-react';
import { UserProfile, TargetDialect, LearnerBadgeState } from '../types';
import { buildCurrentWeek, LearnerActivityMonth } from '../services/activityService';
import { sounds } from '../utils/soundEffects';
import { StreakCalendar } from './StreakCalendar';
import { ThemeStudio } from './ThemeStudio';
import { VOICE_LEVELS, getStoredVoiceProgress } from '../data/voiceGamificationData';
import { ALL_LANGUAGE_PATHS } from '../data/languageJourneyData';
import { TOOLKIT_MODULES } from '../data/toolkitModulesData';
import { getToolkitProgress } from '../utils/toolkitProgress';
import { ProfileActiveModal, SULTI_AVATARS } from './profile/types';
import { EditProfileModal } from './profile/EditProfileModal';
import { AvatarSelectionModal } from './profile/AvatarSelectionModal';
import { LearningPreferencesModal } from './profile/LearningPreferencesModal';
import { LearningProgressModal } from './profile/LearningProgressModal';
import { AiActivityModal } from './profile/AiActivityModal';
import { NotificationSettingsModal } from './profile/NotificationSettingsModal';
import { AccountSecurityModal } from './profile/AccountSecurityModal';
import { PrivacyDataModal } from './profile/PrivacyDataModal';
import { SubscriptionUsageModal } from './profile/SubscriptionUsageModal';
import { HelpSupportModal } from './profile/HelpSupportModal';
import { LogoutConfirmModal } from './profile/LogoutConfirmModal';
import { SavedPhrasesModal } from './profile/SavedPhrasesModal';
import { TranslateModal } from './profile/TranslateModal';
import { supabase } from '../services/supabaseClient';
import { deleteMyAccount } from '../services/accountService';
import { fetchLeaderboard, type LeaderboardEntry } from '../services/learnerProgressService';
import { UserAvatar } from './shared/UserAvatar';

interface ProfileScreenProps {
  profile: UserProfile;
  monthActivity?: LearnerActivityMonth;
  onUpdateDialect: (dialect: TargetDialect) => void;
  onUpdateDailyGoal: (minutes: number) => void;
  onOpenAuditModal?: () => void;
  onUpdateProfile?: (updates: Partial<UserProfile>) => void;
  onNavigateToLearn?: () => void;
  onOpenSultiChat?: (prompt?: string) => void;
  onLogout?: () => void;
  onOpenLogin?: () => void;
  badgeStates?: LearnerBadgeState[];
}

export type ProfileTab = 'overview' | 'account' | 'progress' | 'preferences' | 'security';

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  profile,
  monthActivity,
  onUpdateDialect,
  onUpdateDailyGoal,
  onUpdateProfile,
  onNavigateToLearn,
  onOpenSultiChat,
  onLogout,
  onOpenLogin,
  badgeStates = [],
}) => {
  const [voiceProgress] = useState(getStoredVoiceProgress);
  const [activeModal, setActiveModal] = useState<ProfileActiveModal>(null);
  const [activeTab, setActiveTab] = useState<ProfileTab>('overview');
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchLeaderboard()
      .then((rows) => {
        if (!cancelled) setLeaderboard(rows.slice(0, 10));
      })
      .catch(() => {
        if (!cancelled) setLeaderboard([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Password reset state in security tab
  const completedSet = new Set(profile.completedLessons);
  const toolkitProgress = getToolkitProgress(profile.completedLessons);
  const cebuanoChallenges = ALL_LANGUAGE_PATHS.cebuano.levels.flatMap((level) => level.challenges);
  const completedCebuano = cebuanoChallenges.filter((challenge) =>
    completedSet.has(challenge.id)
  ).length;
  const coreProgress =
    cebuanoChallenges.length > 0
      ? Math.min(100, Math.round((completedCebuano / cebuanoChallenges.length) * 100))
      : 0;

  return (
    <div className="space-y-4 pb-24 px-4 min-[360px]:px-5 pt-0 max-w-[480px] mx-auto animate-in fade-in duration-200">
      {/* ==================================================================== */}
      {/* TOP PROFILE CARD: Identity Hero & Supabase Live Status               */}
      {/* ==================================================================== */}
      <div className="-mx-4 min-[360px]:-mx-5 rounded-none sm:rounded-3xl border-x-0 sm:border-x-2 border-y-2 border-teal-300/80 dark:border-teal-500/40 bg-gradient-to-br from-teal-100/90 via-white to-cyan-100/70 dark:from-teal-950/50 dark:via-elevated dark:to-cyan-950/40 p-5 shadow-lg space-y-4 relative overflow-hidden transition-all">
        {/* Subtle background ambient teal highlight */}
        <div className="absolute top-0 right-0 w-36 h-36 bg-teal-500/10 dark:bg-teal-500/15 rounded-full blur-2xl -mr-8 -mt-8 pointer-events-none" />

        {/* Top Action Row */}
        <div className="flex items-center justify-end relative z-10">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                sounds.playTap();
                setActiveModal('edit_profile');
              }}
              className="p-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 dark:hover:bg-teal-900/60 text-stone-600 dark:text-stone-300 transition-colors cursor-pointer"
              title="Edit Profile Information"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => {
                sounds.playTap();
                setActiveTab('security');
              }}
              className="p-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 dark:hover:bg-teal-900/60 text-stone-600 dark:text-stone-300 transition-colors cursor-pointer"
              title="Account & Security"
            >
              <Shield className="w-3.5 h-3.5 text-teal-500" />
            </button>
          </div>
        </div>

        {/* Identity Details */}
        <div className="flex flex-col items-center text-center space-y-2 relative z-10">
          <div
            className="relative group cursor-pointer"
            onClick={() => {
              sounds.playTap();
              setActiveModal('avatar_picker');
            }}
            title="Tap to upload or change your profile photo"
          >
            <UserAvatar
              src={profile.avatar}
              name={profile.name}
              alt={`${profile.name}'s profile photo`}
              loading="eager"
              className="w-20 h-20 rounded-full border-4 border-teal-500 dark:border-brand shadow-lg group-hover:opacity-90 transition-opacity"
              fallbackClassName="text-2xl"
            />
            <button
              type="button"
              className="absolute -bottom-1 -right-1 bg-teal-500 text-stone-950 p-1.5 rounded-full shadow-md border-2 border-white dark:border-surface cursor-pointer group-hover:scale-105 transition-transform"
              title="Upload or change profile photo"
            >
              <Camera className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-0.5">
            <div className="flex items-center justify-center gap-1.5">
              <h2 className="font-display font-black text-xl text-stone-900 dark:text-white tracking-tight">
                {profile.name}
              </h2>
              <span title="Verified SultiAI Learner" className="text-teal-600 dark:text-teal-400">
                <CheckCircle2 className="w-4 h-4 fill-teal-500/20" />
              </span>
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400 font-mono">{profile.email}</p>
            <div className="flex items-center justify-center gap-2 text-[10px] text-stone-400 mt-0.5">
              <span>Member since {profile.joinedDate}</span>
              <span>•</span>
              <span className="text-teal-600 dark:text-teal-400 font-medium">Active Learner</span>
            </div>
          </div>
        </div>

        {/* 5-SEGMENTED CORE NAVIGATION: Overview · Account · Progress · Preferences · Security */}
        <div className="grid grid-cols-5 gap-1 p-1 bg-teal-100/80 dark:bg-teal-950/70 rounded-2xl border border-teal-300/60 dark:border-teal-500/25 shadow-inner">
          <button
            onClick={() => {
              sounds.playTap();
              setActiveTab('overview');
            }}
            className={`min-h-[38px] py-1.5 px-1 text-[11px] font-bold rounded-xl transition-all cursor-pointer text-center truncate active:scale-[0.97] ${
              activeTab === 'overview'
                ? 'bg-teal-600 dark:bg-teal-500 text-on-brand shadow-sm font-black'
                : 'text-teal-800/80 dark:text-teal-200/80 hover:text-teal-950 dark:hover:text-teal-100'
            }`}
          >
            Overview
          </button>
          <button
            onClick={() => {
              sounds.playTap();
              setActiveTab('account');
            }}
            className={`min-h-[38px] py-1.5 px-1 text-[11px] font-bold rounded-xl transition-all cursor-pointer text-center truncate active:scale-[0.97] ${
              activeTab === 'account'
                ? 'bg-teal-600 dark:bg-teal-500 text-on-brand shadow-sm font-black'
                : 'text-teal-800/80 dark:text-teal-200/80 hover:text-teal-950 dark:hover:text-teal-100'
            }`}
          >
            Account
          </button>
          <button
            onClick={() => {
              sounds.playTap();
              setActiveTab('progress');
            }}
            className={`min-h-[38px] py-1.5 px-1 text-[11px] font-bold rounded-xl transition-all cursor-pointer text-center truncate active:scale-[0.97] ${
              activeTab === 'progress'
                ? 'bg-teal-600 dark:bg-teal-500 text-on-brand shadow-sm font-black'
                : 'text-teal-800/80 dark:text-teal-200/80 hover:text-teal-950 dark:hover:text-teal-100'
            }`}
          >
            Progress
          </button>
          <button
            onClick={() => {
              sounds.playTap();
              setActiveTab('preferences');
            }}
            className={`min-h-[38px] py-1.5 px-1 text-[11px] font-bold rounded-xl transition-all cursor-pointer text-center truncate active:scale-[0.97] ${
              activeTab === 'preferences'
                ? 'bg-teal-600 dark:bg-teal-500 text-on-brand shadow-sm font-black'
                : 'text-teal-800/80 dark:text-teal-200/80 hover:text-teal-950 dark:hover:text-teal-100'
            }`}
          >
            Settings
          </button>
          <button
            onClick={() => {
              sounds.playTap();
              setActiveTab('security');
            }}
            className={`min-h-[38px] py-1.5 px-1 text-[11px] font-bold rounded-xl transition-all cursor-pointer text-center truncate active:scale-[0.97] ${
              activeTab === 'security'
                ? 'bg-teal-600 dark:bg-teal-500 text-on-brand shadow-sm font-black'
                : 'text-teal-800/80 dark:text-teal-200/80 hover:text-teal-950 dark:hover:text-teal-100'
            }`}
          >
            Security
          </button>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* TAB 1: OVERVIEW                                                      */}
      {/* ==================================================================== */}
      {activeTab === 'overview' && (
        <div className="space-y-3.5 animate-in fade-in duration-150">
          {/* Day Streak & Month Monitoring */}
          <div className="rounded-2xl border-2 border-ink/40 dark:border-white/40 bg-gradient-to-br from-teal-100/90 via-white to-cyan-100/70 dark:from-teal-950/50 dark:via-elevated dark:to-cyan-950/40 p-4 shadow-md space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Flame className="w-4 h-4 text-amber-500" />
                <h3 className="font-display font-black text-xs text-stone-900 dark:text-white">
                  Day Streak &amp; Month Activity
                </h3>
              </div>
              <span className="text-xs font-mono font-black text-amber-600 dark:text-amber-400">
                {profile.streakDays} {profile.streakDays === 1 ? 'Day' : 'Days'} in a Row
              </span>
            </div>

            <StreakCalendar
              weeklyActivity={profile.weeklyActivity || buildCurrentWeek(profile.dailyGoalMinutes)}
              monthActivity={monthActivity}
              streakDays={profile.streakDays}
              dailyGoalMinutes={profile.dailyGoalMinutes}
              todayMinutes={profile.todayMinutes}
              streakFreezes={profile.streakFreezesAvailable ?? 1}
              onQuickPractice={() => {
                sounds.playTap();
                onNavigateToLearn?.();
              }}
            />
          </div>

          {/* Leaderboard — top learners ranked by total XP */}
          <div className="rounded-2xl border-2 border-ink/40 dark:border-white/40 bg-gradient-to-br from-teal-100/90 via-white to-cyan-100/70 dark:from-teal-950/50 dark:via-elevated dark:to-cyan-950/40 p-4 shadow-md space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-500" />
                <h3 className="font-display font-black text-xs text-stone-900 dark:text-white">
                  Leaderboard
                </h3>
              </div>
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-stone-400">
                Highest XP
              </span>
            </div>

            {leaderboard === null ? (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="skeleton h-10 rounded-xl" />
                ))}
              </div>
            ) : leaderboard.length === 0 ? (
              <p className="py-3 text-center text-[11px] text-stone-500 dark:text-stone-400">
                No learners on the board yet — be the first to earn XP!
              </p>
            ) : (
              <ol className="max-h-64 space-y-1.5 overflow-y-auto pr-0.5">
                {leaderboard.map((entry) => {
                  const isMe =
                    entry.isCurrentUser ||
                    entry.id === profile.id ||
                    entry.name?.trim().toLowerCase() === profile.name.trim().toLowerCase();
                  const rankTone =
                    entry.rank === 1
                      ? 'text-amber-500'
                      : entry.rank === 2
                        ? 'text-stone-400'
                        : entry.rank === 3
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-stone-400 dark:text-stone-500';
                  const levelLabel = entry.level
                    ? entry.level.charAt(0).toUpperCase() + entry.level.slice(1)
                    : 'Beginner';
                  return (
                    <li
                      key={entry.id}
                      className={`flex items-center gap-2.5 rounded-xl border px-2.5 py-2 ${
                        isMe
                          ? 'border-teal-500/60 bg-teal-500/10 dark:bg-teal-500/15'
                          : 'border-teal-200/60 bg-white/60 dark:border-teal-500/15 dark:bg-elevated/60'
                      }`}
                    >
                      <span
                        className={`w-6 shrink-0 text-center font-mono text-xs font-black ${rankTone}`}
                      >
                        {entry.rank}
                      </span>
                      <UserAvatar
                        src={entry.avatar}
                        name={entry.name}
                        alt={`${entry.name}'s avatar`}
                        className="h-7 w-7 shrink-0 rounded-full border border-teal-200/70 dark:border-teal-500/20"
                        fallbackClassName="text-[10px]"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 truncate text-[11px] font-bold text-stone-900 dark:text-white">
                          <span className="truncate">{entry.name}</span>
                          {isMe && (
                            <span className="shrink-0 rounded-full bg-teal-500 px-1.5 py-px text-[8px] font-black uppercase tracking-wide text-on-brand">
                              You
                            </span>
                          )}
                        </p>
                        <p className="text-[9.5px] font-mono font-bold uppercase tracking-wider text-stone-400">
                          {levelLabel}
                        </p>
                      </div>
                      <span className="shrink-0 text-[11px] font-black tabular-nums text-teal-600 dark:text-teal-400">
                        {entry.xp.toLocaleString()} XP
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: ACCOUNT — PERSONAL INFO, AVATARS, AND SUPABASE SYNC           */}
      {/* ==================================================================== */}
      {activeTab === 'account' && (
        <div className="space-y-3.5 animate-in fade-in duration-150">
          {/* Account Details Card */}
          <div className="rounded-2xl p-4 border-2 border-ink/40 dark:border-white/40 bg-gradient-to-br from-teal-100/90 via-white to-cyan-100/70 dark:from-teal-950/50 dark:via-elevated dark:to-cyan-950/40 shadow-md space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-black text-xs text-stone-900 dark:text-white flex items-center gap-2">
                <User className="w-4 h-4 text-teal-500" />
                Personal Information
              </h3>
              <button
                onClick={() => {
                  sounds.playTap();
                  setActiveModal('edit_profile');
                }}
                className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Edit3 className="w-3 h-3" />
                <span>Edit</span>
              </button>
            </div>

            <div className="space-y-2 text-xs divide-y divide-teal-100 dark:divide-teal-500/15">
              <div className="pt-1.5 flex items-center justify-between">
                <span className="text-stone-500 dark:text-stone-400">Display Name</span>
                <span className="font-bold text-stone-900 dark:text-white font-display">
                  {profile.name}
                </span>
              </div>
              <div className="pt-2 flex items-center justify-between">
                <span className="text-stone-500 dark:text-stone-400">Email Address</span>
                <span className="font-mono text-stone-700 dark:text-stone-300">
                  {profile.email}
                </span>
              </div>
              <div className="pt-2 flex items-center justify-between">
                <span className="text-stone-500 dark:text-stone-400">Account ID</span>
                <span className="font-mono text-[11px] text-stone-500 dark:text-stone-400">
                  {profile.id}
                </span>
              </div>
              <div className="pt-2 flex items-center justify-between">
                <span className="text-stone-500 dark:text-stone-400">Sign-in Provider</span>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold font-mono px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-300 border border-teal-200/70 dark:border-teal-500/20">
                  {profile.authProvider === 'google' ? 'Google Provider' : 'Email Provider'}
                </span>
              </div>
              <div className="pt-2 flex items-center justify-between">
                <span className="text-stone-500 dark:text-stone-400">Account Action</span>
                {onOpenLogin ? (
                  <button
                    onClick={() => {
                      sounds.playTap();
                      onOpenLogin();
                    }}
                    className="text-[11px] font-bold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    Switch or Sign In with Another Account →
                  </button>
                ) : (
                  <span className="text-[11px] text-stone-400">Signed In</span>
                )}
              </div>
            </div>
          </div>

          {/* SultiAI Avatar Selection Roster */}
          <div className="rounded-2xl p-4 border-2 border-ink/40 dark:border-white/40 bg-gradient-to-br from-teal-100/90 via-white to-cyan-100/70 dark:from-teal-950/50 dark:via-elevated dark:to-cyan-950/40 shadow-md space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-black text-xs text-stone-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500" />
                Profile Photo & Avatar
              </h3>
              <span className="text-[10px] text-stone-400">Tap to select</span>
            </div>

            <button
              type="button"
              onClick={() => {
                sounds.playTap();
                setActiveModal('avatar_picker');
              }}
              className="w-full flex items-center gap-2.5 p-2.5 rounded-2xl border border-dashed border-teal-500/60 bg-teal-50/60 dark:bg-teal-950/30 hover:bg-teal-50 dark:hover:bg-teal-950/50 transition-colors cursor-pointer text-left"
            >
              <span className="w-9 h-9 shrink-0 rounded-xl bg-teal-500 text-stone-950 flex items-center justify-center shadow-sm">
                <Upload className="w-4 h-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-black text-stone-900 dark:text-white">
                  Upload or change profile photo
                </span>
                <span className="block text-[10px] text-stone-500 dark:text-stone-400">
                  Choose a photo from your device or pick a SultiAI avatar
                </span>
              </span>
              <ChevronRight className="w-4 h-4 shrink-0 text-teal-600 dark:text-teal-400" />
            </button>

            <div className="grid grid-cols-4 gap-2.5">
              {SULTI_AVATARS.map((av) => {
                const isSelected = profile.avatar === av.url;
                return (
                  <button
                    key={av.id}
                    onClick={() => {
                      sounds.playTap();
                      onUpdateProfile?.({ avatar: av.url });
                      if (supabase && profile.id) {
                        Promise.resolve(
                          supabase
                            .from('profiles')
                            .update({ avatar_url: av.url })
                            .eq('id', profile.id)
                        ).catch(() => {});
                      }
                      sounds.playCorrect();
                    }}
                    className={`relative p-1.5 rounded-2xl border flex flex-col items-center gap-1 transition-all cursor-pointer group ${
                      isSelected
                        ? 'bg-teal-50/80 dark:bg-teal-950/50 border-teal-500 ring-2 ring-teal-400/40 shadow-xs'
                        : 'bg-teal-50/60 dark:bg-teal-500/10 border-teal-200/70 dark:border-teal-500/15 hover:border-teal-500/40'
                    }`}
                  >
                    <UserAvatar
                      src={av.url}
                      name={av.name}
                      alt={av.name}
                      className="w-11 h-11 rounded-full border-2 border-white dark:border-teal-900"
                      fallbackClassName="text-base"
                    />
                    <span className="text-[9.5px] font-bold text-stone-800 dark:text-stone-200 truncate w-full text-center">
                      {av.name}
                    </span>
                    {isSelected && (
                      <span className="absolute -top-1 -right-1 w-4 h-4 bg-teal-500 text-stone-950 rounded-full flex items-center justify-center text-[9px] font-black border border-white dark:border-surface">
                        ✓
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Subscription Quotas Shortcut */}
          <button
            onClick={() => {
              sounds.playTap();
              setActiveModal('subscription');
            }}
            className="w-full p-3.5 rounded-2xl border-2 border-ink/40 dark:border-white/40 bg-gradient-to-br from-teal-100/90 via-white to-cyan-100/70 dark:from-teal-950/50 dark:via-elevated dark:to-cyan-950/40 hover:border-teal-500/60 shadow-md flex items-center justify-between text-left transition-all cursor-pointer group active:scale-[0.99]"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                <Award className="w-4 h-4" />
              </div>
              <div>
                <div className="font-display font-black text-xs text-stone-900 dark:text-white">
                  Subscription & AI Quota Entitlements
                </div>
                <div className="text-[10px] text-stone-500 dark:text-stone-400">
                  Scholar tier access & 2-minute voice session details
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-stone-400 group-hover:translate-x-0.5 transition-transform" />
          </button>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 3: MY PROGRESS — 13 MODULES, ACHIEVEMENTS, AND LESSONS           */}
      {/* ==================================================================== */}
      {activeTab === 'progress' && (
        <div className="space-y-3.5 animate-in fade-in duration-150">
          {/* Top Progress Summary Card */}
          <div className="p-4 rounded-2xl border-2 border-ink/40 dark:border-white/40 bg-gradient-to-br from-teal-100/90 via-white to-cyan-100/70 dark:from-teal-950/50 dark:via-elevated dark:to-cyan-950/40 shadow-md space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-teal-700 dark:text-teal-300 font-bold block">
                  Curriculum Completion
                </span>
                <h3 className="font-display font-black text-base text-stone-900 dark:text-white">
                  {completedCebuano} Completed Challenges
                </h3>
              </div>
              <div className="text-right">
                <span className="text-lg font-black font-mono text-teal-800 dark:text-teal-200">
                  {coreProgress}%
                </span>
                <span className="text-[10px] text-stone-500 dark:text-stone-400 block">
                  Core Progress
                </span>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="w-full h-2.5 bg-teal-100 dark:bg-teal-500/25 rounded-full overflow-hidden p-0.5 border border-teal-200/70 dark:border-teal-500/30">
              <div
                className="h-full bg-gradient-to-r from-teal-500 to-emerald-400 rounded-full transition-all duration-500"
                style={{ width: `${Math.max(8, coreProgress)}%` }}
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[10.5px] text-stone-600 dark:text-stone-300 font-medium">
                {profile.vocabularyMastered} Cebuano / Bisaya words active in memory
              </span>
              <button
                onClick={() => {
                  sounds.playTap();
                  onNavigateToLearn?.();
                }}
                className="text-[11px] font-bold text-teal-700 dark:text-teal-300 hover:underline flex items-center gap-1 cursor-pointer active:scale-[0.97] transition-transform"
              >
                <span>Go to Lessons</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* 13 Toolkit Modules Breakdown */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-mono text-stone-500 dark:text-stone-400 font-bold uppercase tracking-wider">
                13 SultiAI Learning Modules
              </span>
              <span className="text-[10px] text-stone-400">Course Tracks</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {TOOLKIT_MODULES.slice(0, 6).map((mod) => (
                <div
                  key={mod.id}
                  className="p-3 rounded-2xl border-2 border-ink/40 dark:border-white/40 bg-gradient-to-br from-teal-100/90 via-white to-cyan-100/70 dark:from-teal-950/50 dark:via-elevated dark:to-cyan-950/40 shadow-sm space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">{mod.icon}</span>
                      <div className="min-w-0">
                        <div className="font-display font-black text-xs text-stone-900 dark:text-white truncate">
                          {mod.title}
                        </div>
                        <div className="text-[10px] text-stone-500 dark:text-stone-400 truncate">
                          {mod.purpose}
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono font-bold text-teal-600 dark:text-teal-400">
                      {toolkitProgress[mod.id] || 0}%
                    </span>
                  </div>

                  <div className="w-full h-1.5 bg-teal-100 dark:bg-teal-500/25 rounded-full overflow-hidden border border-teal-200/70 dark:border-teal-500/30">
                    <div
                      className="h-full bg-gradient-to-r from-teal-500 to-emerald-400 rounded-full"
                      style={{ width: `${toolkitProgress[mod.id] || 0}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <button
              onClick={() => {
                sounds.playTap();
                setActiveModal('progress');
              }}
              className="w-full py-2.5 px-3 bg-teal-100 hover:bg-teal-200/80 dark:bg-teal-500/15 dark:hover:bg-teal-500/25 text-teal-800 dark:text-teal-200 rounded-2xl text-xs font-bold text-center transition-all cursor-pointer border-2 border-teal-300/80 dark:border-teal-400/40 active:scale-[0.98]"
            >
              View Full 13 Modules & Mastery Badges Breakdown →
            </button>
          </div>

          {/* Voice Levels & Earned Badges */}
          <div className="rounded-2xl p-4 border-2 border-ink/40 dark:border-white/40 bg-gradient-to-br from-teal-100/90 via-white to-cyan-100/70 dark:from-teal-950/50 dark:via-elevated dark:to-cyan-950/40 shadow-md space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-black text-xs text-stone-900 dark:text-white flex items-center gap-2">
                <Mic className="w-4 h-4 text-teal-500" />
                Whisper Voice Mastery Badges
              </h3>
              <span className="text-[10px] font-mono text-teal-600 dark:text-teal-400 font-bold">
                {voiceProgress.earnedBadges.length} Earned
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {VOICE_LEVELS.slice(0, 4).map((level) => {
                const isEarned = voiceProgress.earnedBadges.includes(level.badge.id);
                return (
                  <div
                    key={level.badge.id}
                    className={`p-2.5 rounded-2xl border-2 flex items-center gap-2 transition-all ${
                      isEarned
                        ? 'bg-amber-50/60 dark:bg-amber-950/30 border-amber-300 dark:border-amber-400/50'
                        : 'bg-teal-50/70 dark:bg-teal-500/10 border-teal-300/70 dark:border-teal-400/40 opacity-60'
                    }`}
                  >
                    <div className="text-xl shrink-0">{isEarned ? level.badge.icon : '🔒'}</div>
                    <div className="min-w-0">
                      <div className="font-display font-black text-xs text-stone-900 dark:text-white truncate">
                        {level.badge.nameBisaya}
                      </div>
                      <div className="text-[9.5px] text-stone-500 dark:text-stone-400 truncate">
                        {level.badge.name}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Weekly Learning Activity */}
          <div className="rounded-2xl p-4 border-2 border-ink/40 dark:border-white/40 bg-gradient-to-br from-teal-100/90 via-white to-cyan-100/70 dark:from-teal-950/50 dark:via-elevated dark:to-cyan-950/40 shadow-md space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-black text-xs text-stone-900 dark:text-white flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-indigo-500" />
                Weekly Learning Activity
              </h3>
              <span className="text-[10px] font-mono text-stone-400">Daily Minutes</span>
            </div>

            <div className="grid grid-cols-7 gap-1.5 pt-2 text-center">
              {(profile.weeklyActivity || buildCurrentWeek(profile.dailyGoalMinutes))
                .slice(-7)
                .map((d, i) => (
                  <div key={i} className="flex flex-col items-center gap-1.5">
                    <div className="w-full bg-teal-100 dark:bg-teal-500/25 rounded-lg h-16 flex items-end p-1 justify-center border border-teal-200/70 dark:border-teal-500/30">
                      <div
                        className={`w-full rounded-md transition-all ${
                          d.goalMet ? 'bg-teal-500' : 'bg-amber-400'
                        }`}
                        style={{
                          height: `${Math.min(100, Math.max(15, (d.minutes / (d.goalMinutes || 15)) * 100))}%`,
                        }}
                        title={`${d.dayBisaya || d.dayOfWeek}: ${d.minutes} mins`}
                      />
                    </div>
                    <span className="text-[10px] font-bold text-stone-600 dark:text-stone-400">
                      {d.dayBisaya || d.dayOfWeek}
                    </span>
                    <span className="text-[9px] font-mono text-stone-400 tabular-nums">
                      {d.minutes}m
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 4: SETTINGS — APPEARANCE & THEME ONLY                            */}
      {/* ==================================================================== */}
      {activeTab === 'preferences' && (
        <div className="space-y-3.5 animate-in fade-in duration-150">
          {/* Theme Studio — presets, accents, custom builder, prefs */}
          <div className="space-y-1">
            <h3 className="px-1 text-xs font-black text-stone-900 dark:text-white flex items-center gap-2 font-display">
              <Sun className="w-4 h-4 text-amber-500" />
              Appearance & Theme Studio
            </h3>
            <p className="px-1 text-[11px] text-stone-500 dark:text-stone-400">
              Craft your perfect look — presets, accent colors, custom themes, and interface
              preferences.
            </p>
          </div>
          <ThemeStudio />

          {/* Notifications Preferences */}
          <button
            type="button"
            onClick={() => {
              sounds.playTap();
              setActiveModal('notifications');
            }}
            className="w-full p-4 rounded-2xl border-2 border-ink/40 dark:border-white/40 bg-gradient-to-br from-teal-100/90 via-white to-cyan-100/70 dark:from-teal-950/50 dark:via-elevated dark:to-cyan-950/40 shadow-md flex items-center justify-between gap-3 text-left hover:border-teal-500/60 transition-all cursor-pointer group active:scale-[0.99]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="font-display font-bold text-sm text-stone-900 dark:text-white group-hover:text-teal-600 dark:group-hover:text-teal-300 transition-colors">
                  Notifications
                </div>
                <div className="text-[11px] text-stone-500 dark:text-stone-400 font-normal">
                  Achievements, reminders, ug account alerts
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
          </button>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 5: SECURITY — PASSWORD, PRIVACY, SESSIONS, DANGER ZONE           */}
      {/* ==================================================================== */}
      {activeTab === 'security' && (
        <div className="space-y-3.5 animate-in fade-in duration-150">
          {/* Danger Zone: Log Out & Account Deletion */}
          <div className="p-4 rounded-2xl bg-rose-50/60 dark:bg-rose-950/30 border-2 border-rose-300/80 dark:border-rose-500/40 shadow-md space-y-3">
            <h3 className="text-xs font-black text-rose-800 dark:text-rose-300 flex items-center gap-2 font-display">
              <AlertTriangle className="w-4 h-4 text-rose-500" />
              Account Actions
            </h3>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  sounds.playTap();
                  setActiveModal('logout_confirm');
                }}
                className="w-full py-3 px-4 bg-gradient-to-br from-teal-50/90 via-white to-cyan-50/60 dark:from-teal-950/30 dark:via-elevated dark:to-cyan-950/20 hover:bg-teal-50 dark:hover:bg-teal-900/50 text-stone-800 dark:text-stone-200 rounded-2xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer border border-teal-200/70 dark:border-teal-500/20"
              >
                <LogOut className="w-4 h-4 text-stone-500" />
                <span>Log Out of SultiAI</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  sounds.playTap();
                  setActiveModal('security');
                }}
                className="w-full py-3 px-4 bg-rose-600 hover:bg-rose-500 text-white rounded-2xl text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md active:scale-[0.98]"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete Account & Erase All Progress</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL FLOWS (Deep flows connected to real state and Supabase)        */}
      {/* ==================================================================== */}

      {/* Edit Profile Modal */}
      {activeModal === 'edit_profile' && (
        <EditProfileModal
          profile={profile}
          onSave={(updates) => {
            if (updates.targetDialect) onUpdateDialect(updates.targetDialect);
            if (updates.dailyGoalMinutes) onUpdateDailyGoal(updates.dailyGoalMinutes);
            onUpdateProfile?.(updates);
          }}
          onOpenAvatarPicker={() => setActiveModal('avatar_picker')}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* Avatar Selection Modal */}
      {activeModal === 'avatar_picker' && (
        <AvatarSelectionModal
          currentAvatar={profile.avatar}
          userId={profile.id}
          onSelectAvatar={(newAvatar) => {
            onUpdateProfile?.({ avatar: newAvatar });
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* Learning Preferences Modal */}
      {activeModal === 'learning_prefs' && (
        <LearningPreferencesModal
          profile={profile}
          onSavePreferences={(prefs) => {
            if (prefs.targetDialect) onUpdateDialect(prefs.targetDialect);
            if (prefs.dailyGoalMinutes) onUpdateDailyGoal(prefs.dailyGoalMinutes);
            onUpdateProfile?.({
              targetDialect: prefs.targetDialect,
              dailyGoalMinutes: prefs.dailyGoalMinutes,
            });
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* My Learning Progress Modal */}
      {activeModal === 'progress' && (
        <LearningProgressModal
          profile={profile}
          badgeStates={badgeStates}
          onNavigateToLearn={() => {
            setActiveModal(null);
            onNavigateToLearn?.();
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* AI Activity History Modal */}
      {activeModal === 'ai_activity' && (
        <AiActivityModal
          userId={profile.id}
          onOpenSultiChat={(prompt) => {
            setActiveModal(null);
            onOpenSultiChat?.(prompt);
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* Notification Preferences Modal */}
      {activeModal === 'notifications' && (
        <NotificationSettingsModal onClose={() => setActiveModal(null)} />
      )}

      {/* Account & Security Modal */}
      {activeModal === 'security' && (
        <AccountSecurityModal
          profile={profile}
          onDeleteAccount={async () => {
            const result = await deleteMyAccount();
            if (result.success) {
              // The auth user is already gone server-side; log the local
              // session out so the app returns to the login screen.
              onLogout?.();
            }
            return result;
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* Privacy & Data Management Modal */}
      {activeModal === 'privacy' && (
        <PrivacyDataModal profile={profile} onClose={() => setActiveModal(null)} />
      )}

      {/* Subscription & Usage Modal */}
      {activeModal === 'subscription' && (
        <SubscriptionUsageModal onClose={() => setActiveModal(null)} />
      )}

      {/* Help & Support Modal */}
      {activeModal === 'help_support' && <HelpSupportModal onClose={() => setActiveModal(null)} />}

      {/* Saved Phrases Modal */}
      {activeModal === 'saved_phrases' && (
        <SavedPhrasesModal onClose={() => setActiveModal(null)} />
      )}

      {/* Translation Modal */}
      {activeModal === 'translate' && <TranslateModal onClose={() => setActiveModal(null)} />}

      {/* Logout Confirmation Dialog */}
      {activeModal === 'logout_confirm' && (
        <LogoutConfirmModal
          userName={profile.name}
          onConfirmLogout={() => {
            onLogout?.();
          }}
          onClose={() => setActiveModal(null)}
        />
      )}
    </div>
  );
};
