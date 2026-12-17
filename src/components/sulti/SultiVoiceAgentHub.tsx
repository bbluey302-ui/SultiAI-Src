import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Mic,
  Clock,
  Sparkles,
  Check,
  ChevronRight,
  Volume2,
  X,
  Trophy,
  Settings2,
  Bot,
  Pencil,
} from 'lucide-react';
import { AiCoach, AiCoachId, AiVoiceSession, MajorAiLanguage } from '../../types/aiHub';
import { AI_COACHES } from '../../data/aiCoachesData';
import { resolveCoach, useCustomCoaches } from '../../services/customAgentsService';
import { AgentSettingsSheet } from './AgentSettingsSheet';
import { CustomBotBuilderModal } from './CustomBotBuilderModal';
import { MicDeviceSelector } from '../shared/MicDeviceSelector';
import { sounds } from '../../utils/soundEffects';

interface SultiVoiceAgentHubProps {
  currentLanguage: MajorAiLanguage;
  recentSessions?: AiVoiceSession[];
  onBackToHub: () => void;
  onStartVoiceSession: (config: {
    coachId: AiCoachId;
    targetLanguage: MajorAiLanguage;
    scenarioTitle: string;
    difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  }) => void;
}

const LANGUAGE_LABELS: Record<MajorAiLanguage, string> = {
  cebuano: 'Bisaya',
  filipino: 'Filipino',
  english: 'English',
};

const formatDuration = (seconds: number) => {
  const safe = Math.max(0, Math.round(seconds || 0));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
};

const coachFirstName = (coach: AiCoach) => coach.name.replace('Sulti AI ', '');

export const SultiVoiceAgentHub: React.FC<SultiVoiceAgentHubProps> = ({
  currentLanguage,
  recentSessions = [],
  onBackToHub,
  onStartVoiceSession,
}) => {
  const [configuringCoach, setConfiguringCoach] = useState<AiCoach | null>(null);
  const [targetLang, setTargetLang] = useState<MajorAiLanguage>(currentLanguage);
  const [selectedScenarioGoal, setSelectedScenarioGoal] = useState<string>('');
  const [difficulty, setDifficulty] = useState<'Beginner' | 'Intermediate' | 'Advanced'>(
    'Beginner'
  );
  // Learner-created bots saved on this device, plus the shared settings sheet.
  const customCoaches = useCustomCoaches();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingBot, setEditingBot] = useState<AiCoach | null>(null);

  const voiceCoaches = useMemo(
    () => [
      ...AI_COACHES,
      ...customCoaches.filter((coach) => coach.scope === 'both' || coach.scope === 'voice'),
    ],
    [customCoaches]
  );

  const openBuilder = (bot: AiCoach | null = null) => {
    sounds.playTap();
    setEditingBot(bot);
    setBuilderOpen(true);
  };

  const handleOpenConfig = (coach: AiCoach) => {
    sounds.playTap();
    setConfiguringCoach(coach);
    setTargetLang(coach.primaryLanguage);
    setSelectedScenarioGoal(coach.practiceExamples[0] || 'Everyday conversational practice');
  };

  const handleStartSession = () => {
    if (!configuringCoach) return;
    sounds.playTap();
    onStartVoiceSession({
      coachId: configuringCoach.id,
      targetLanguage: targetLang,
      scenarioTitle: selectedScenarioGoal,
      difficulty,
    });
  };

  const filteredCoaches = voiceCoaches;

  const sessionStats = useMemo(() => {
    const finished = recentSessions.filter(
      (session) => session.status === 'completed' || session.status === 'timeout'
    );
    const totalSeconds = finished.reduce((sum, session) => sum + (session.durationSeconds || 0), 0);
    const totalScore = finished.reduce(
      (sum, session) => sum + (session.speechScoreAverage || 0),
      0
    );

    return {
      sessions: finished.length,
      minutes: totalSeconds > 0 ? Math.max(1, Math.round(totalSeconds / 60)) : 0,
      averageScore: finished.length ? Math.round(totalScore / finished.length) : 0,
    };
  }, [recentSessions]);

  const latestSessions = useMemo(
    () =>
      [...recentSessions]
        .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
        .slice(0, 3),
    [recentSessions]
  );

  return (
    <div className="space-y-4 pb-12 select-none animate-in fade-in duration-200">
      {/* Unified header card: nav controls + title + mode switcher — full-bleed like Chat Agent */}
      <div className="-mx-4 min-[360px]:-mx-5 rounded-none sm:rounded-2xl border-2 border-x-0 sm:border-x-2 border-teal-300/80 dark:border-teal-500/40 bg-gradient-to-br from-teal-100/80 via-white to-cyan-100/60 dark:from-teal-950/50 dark:via-[#1B3242] dark:to-cyan-950/30 shadow-md p-4 min-[360px]:px-5 space-y-3">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={() => {
              sounds.playTap();
              onBackToHub();
            }}
            className="min-h-[40px] px-2.5 rounded-2xl bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-stone-700 dark:text-stone-300 border border-teal-200/70 dark:border-teal-500/20 flex items-center gap-1.5 text-xs font-bold cursor-pointer active:scale-95 transition-all"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Sulti Hub</span>
          </button>

          <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-cyan-700 dark:text-cyan-300 font-mono text-[9.5px] font-bold whitespace-nowrap">
              <Clock className="w-3 h-3 shrink-0" />
              <span>
                2-min free<span className="hidden min-[360px]:inline"> session</span>
              </span>
            </div>
            <button
              onClick={() => {
                sounds.playTap();
                setSettingsOpen(true);
              }}
              aria-label="Voice settings"
              className="min-h-[34px] min-w-[34px] rounded-2xl bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-stone-600 dark:text-stone-300 border border-teal-200/70 dark:border-teal-500/20 flex items-center justify-center cursor-pointer active:scale-95 transition-all"
            >
              <Settings2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Screen title */}
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-black text-stone-900 dark:text-white leading-tight">
            Voice Agent
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400 font-medium mt-0.5">
            Practice with a coach, or create your own custom bot.
          </p>
        </div>

        {/* Mode bar: practice (active) + create a bot action */}
        <div className="grid grid-cols-2 gap-1 rounded-2xl border border-teal-200/70 dark:border-teal-500/25 bg-teal-100/80 dark:bg-teal-950/60 p-1">
          <button
            type="button"
            className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl text-[11px] font-black bg-teal-600 dark:bg-teal-500 text-on-brand shadow-sm"
          >
            <Mic className="h-3.5 w-3.5" />
            AI Conversation Practice
          </button>
          <button
            type="button"
            onClick={() => openBuilder(null)}
            className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl text-[11px] font-black bg-white/80 dark:bg-white/10 text-teal-800 dark:text-teal-200 border border-teal-300/60 dark:border-teal-400/40 hover:bg-white dark:hover:bg-white/15 transition-all cursor-pointer active:scale-[0.97]"
          >
            <Bot className="h-3.5 w-3.5" />
            Create a Bot
          </button>
        </div>

        {/* Microphone input picker — applies to every voice session */}
        <MicDeviceSelector />
      </div>
      {/* Voice practice snapshot */}
      <section className="relative overflow-hidden rounded-3xl border border-cyan-500/25 bg-gradient-to-br from-cyan-500/15 via-teal-500/10 to-transparent dark:from-cyan-950/50 dark:via-teal-950/30 dark:to-transparent p-3.5 shadow-xs">
        <div className="absolute -top-10 -right-8 w-32 h-32 rounded-full bg-cyan-500/20 blur-3xl pointer-events-none" />

        <div className="relative flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-cyan-700 dark:text-cyan-300 text-[9.5px] font-mono font-black uppercase tracking-wider">
              <Volume2 className="w-3 h-3" />
              <span>Live Voice Studio</span>
            </div>
            <h2 className="font-display font-black text-sm text-stone-900 dark:text-white mt-2">
              Ready to speak, loud and proud
            </h2>
            <p className="text-[11px] text-stone-500 dark:text-stone-300 leading-snug mt-0.5">
              Live transcript · pronunciation score · coach feedback
            </p>
          </div>

          <span className="shrink-0 w-11 h-11 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-xl shadow-inner">
            🎙️
          </span>
        </div>

        <div className="relative grid grid-cols-3 gap-2 mt-3">
          <div className="rounded-2xl bg-white/80 dark:bg-teal-950/40 border border-white/60 dark:border-teal-500/20 p-2.5 text-center backdrop-blur-xs">
            <div className="flex items-center justify-center gap-1 text-[9px] font-mono font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
              <Mic className="w-3 h-3" />
              <span>Sessions</span>
            </div>
            <div className="text-lg font-black font-mono text-stone-900 dark:text-white leading-tight">
              {sessionStats.sessions}
            </div>
          </div>

          <div className="rounded-2xl bg-white/80 dark:bg-teal-950/40 border border-white/60 dark:border-teal-500/20 p-2.5 text-center backdrop-blur-xs">
            <div className="flex items-center justify-center gap-1 text-[9px] font-mono font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
              <Clock className="w-3 h-3" />
              <span>Minutes</span>
            </div>
            <div className="text-lg font-black font-mono text-cyan-700 dark:text-cyan-300 leading-tight">
              {sessionStats.minutes}
            </div>
          </div>

          <div className="rounded-2xl bg-white/80 dark:bg-teal-950/40 border border-white/60 dark:border-teal-500/20 p-2.5 text-center backdrop-blur-xs">
            <div className="flex items-center justify-center gap-1 text-[9px] font-mono font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
              <Trophy className="w-3 h-3" />
              <span>Avg score</span>
            </div>
            <div className="text-lg font-black font-mono text-emerald-700 dark:text-emerald-300 leading-tight">
              {sessionStats.sessions ? `${sessionStats.averageScore}%` : '—'}
            </div>
          </div>
        </div>
      </section>

      {/* Coach directory */}
      <section className="space-y-2.5">
        <div className="flex items-end justify-between gap-2">
          <div>
            <h2 className="font-display font-black text-sm text-stone-900 dark:text-white">
              Choose your voice coach
            </h2>
            <p className="text-[10.5px] text-stone-500 dark:text-stone-400">
              {filteredCoaches.length} of {voiceCoaches.length} coaches available
            </p>
          </div>
          <span className="text-[9.5px] font-mono font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300 bg-cyan-500/10 border border-cyan-500/25 px-2 py-1 rounded-lg">
            Tap to start
          </span>
        </div>

        {/* Coach cards */}
        {filteredCoaches.length === 0 ? (
          <div className="p-6 text-center rounded-2xl bg-white/80 dark:bg-white/5 border border-teal-200/70 dark:border-teal-500/20 space-y-2">
            <div className="w-11 h-11 rounded-2xl bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-200/60 dark:border-teal-500/25 flex items-center justify-center mx-auto">
              <Mic className="w-5 h-5" />
            </div>
            <p className="text-sm font-bold text-stone-900 dark:text-white">
              No coaches available right now
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredCoaches.map((coach) => {
              const matchesCurrentLanguage = coach.supportedLanguages.includes(currentLanguage);

              return (
                <article
                  key={coach.id}
                  className="p-3.5 rounded-2xl bg-gradient-to-br from-teal-50/90 via-white to-cyan-50/60 dark:from-teal-950/30 dark:via-[#1B3242] dark:to-cyan-950/20 border-2 border-ink/40 dark:border-white/40 hover:border-teal-600/70 dark:hover:border-teal-400/60 transition-all shadow-md space-y-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="relative shrink-0">
                      <img
                        src={coach.avatar}
                        alt={coach.name}
                        className="w-14 h-14 rounded-2xl object-cover border-2 border-cyan-500/40"
                      />
                      <span className="absolute -bottom-1 -right-1 text-[12px] leading-none bg-teal-900 border border-teal-500/30 px-1 py-0.5 rounded-md shadow-xs">
                        {coach.flag}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      {/* Name gets its own full-width line so it never truncates */}
                      <h3 className="font-display font-black text-[15px] leading-tight text-stone-900 dark:text-white break-words">
                        {coach.name}
                      </h3>

                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20">
                          {coach.role}
                        </span>
                        {coach.isCustom && (
                          <span className="text-[9px] font-mono font-black uppercase tracking-wider px-1.5 py-0.5 rounded-lg bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/25">
                            Your bot
                          </span>
                        )}
                        {matchesCurrentLanguage && (
                          <span className="text-[9px] font-mono font-black uppercase tracking-wider px-1.5 py-0.5 rounded-lg bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/25">
                            {LANGUAGE_LABELS[currentLanguage]} ready
                          </span>
                        )}
                      </div>

                      <p className="mt-1.5 text-[11px] font-semibold text-teal-600 dark:text-teal-400 leading-snug line-clamp-2">
                        {coach.specialty}
                      </p>
                    </div>
                  </div>

                  <p className="text-[11.5px] text-stone-600 dark:text-stone-400 leading-relaxed line-clamp-2">
                    {coach.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {coach.supportedLanguages.map((language) => (
                      <span
                        key={language}
                        className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-lg border ${
                          language === currentLanguage
                            ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/25'
                            : 'bg-teal-50 dark:bg-teal-500/10 text-stone-600 dark:text-stone-300 border-teal-200/70 dark:border-teal-500/20'
                        }`}
                      >
                        {LANGUAGE_LABELS[language]}
                      </span>
                    ))}
                    <span className="ml-auto text-[9.5px] font-mono font-bold text-stone-400">
                      {coach.practiceExamples.length} scenarios
                    </span>
                  </div>

                  <button
                    onClick={() => handleOpenConfig(coach)}
                    aria-label={`Start a voice session with ${coach.name}`}
                    className="w-full min-h-[44px] px-3 rounded-2xl bg-teal-700 hover:bg-teal-600 text-on-brand font-display font-black text-xs flex items-center justify-between gap-2 cursor-pointer active:scale-[0.98] transition-all shadow-sm"
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <Mic className="w-4 h-4 shrink-0" />
                      <span className="truncate">Start with {coachFirstName(coach)}</span>
                    </span>
                    <span className="flex items-center gap-1 shrink-0">
                      {coach.isCustom && (
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={(e) => {
                            e.stopPropagation();
                            openBuilder(coach);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.stopPropagation();
                              openBuilder(coach);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white/80 dark:bg-white/10 text-teal-700 dark:text-teal-300 border border-teal-300/60 dark:border-teal-400/40 text-[10px] font-black hover:bg-white dark:hover:bg-white/15 transition-all cursor-pointer active:scale-[0.97]"
                        >
                          <Pencil className="w-3 h-3" />
                          Edit
                        </span>
                      )}
                      <ChevronRight className="w-4 h-4" />
                    </span>
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent voice sessions */}
      {latestSessions.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-black text-sm text-stone-900 dark:text-white flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-cyan-500" />
              Recent voice sessions
            </h2>
            <span className="text-[10px] font-mono text-stone-400">
              {latestSessions.length} latest
            </span>
          </div>

          <div className="space-y-1.5">
            {latestSessions.map((session) => {
              const sessionCoach = resolveCoach(session.agentId);
              return (
                <div
                  key={session.id}
                  className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-gradient-to-br from-teal-50/90 via-white to-cyan-50/60 dark:from-teal-950/30 dark:via-[#1B3242] dark:to-cyan-950/20 border border-teal-200/70 dark:border-teal-500/20 shadow-xs"
                >
                  <img
                    src={sessionCoach.avatar}
                    alt={sessionCoach.name}
                    className="w-9 h-9 rounded-xl object-cover shrink-0 border border-cyan-500/30"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11.5px] font-black text-stone-900 dark:text-white truncate">
                        {sessionCoach.name}
                      </span>
                      {session.status === 'timeout' && (
                        <span className="shrink-0 text-[8.5px] font-mono font-bold uppercase tracking-wider px-1 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                          Timeout
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-stone-500 dark:text-stone-400 truncate">
                      {session.scenarioTitle || 'Free speaking practice'}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-mono font-black text-cyan-700 dark:text-cyan-300">
                      {session.speechScoreAverage}%
                    </div>
                    <div className="text-[9px] font-mono text-stone-400">
                      {formatDuration(session.durationSeconds)} min
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ======================================================================= */}
      {/* COACH CONFIGURATION SHEET                                               */}
      {/* ======================================================================= */}
      {configuringCoach && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in">
          <div className="w-full max-w-md bg-gradient-to-br from-teal-50/90 via-white to-cyan-50/60 dark:from-teal-950/30 dark:via-[#1B3242] dark:to-cyan-950/20 rounded-t-3xl sm:rounded-3xl border border-teal-200/70 dark:border-teal-500/20 p-4 sm:p-5 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-start justify-between gap-3 pb-2 border-b border-teal-200/70 dark:border-teal-500/20">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={configuringCoach.avatar}
                  alt={configuringCoach.name}
                  className="w-11 h-11 rounded-2xl object-cover border border-cyan-500/40 shrink-0"
                />
                <div className="min-w-0">
                  <h3 className="font-display font-black text-sm text-stone-900 dark:text-white break-words">
                    {configuringCoach.name}
                  </h3>
                  <p className="text-[11px] text-cyan-600 dark:text-cyan-400 font-semibold leading-snug break-words">
                    {configuringCoach.role} · {configuringCoach.specialty}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setConfiguringCoach(null)}
                aria-label="Close coach settings"
                className="shrink-0 w-8 h-8 rounded-full bg-teal-50 dark:bg-teal-500/15 text-stone-500 hover:text-stone-900 dark:hover:text-on-brand flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Target Language Selection */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-900 dark:text-white">
                Target Speaking Language
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['cebuano', 'filipino', 'english'] as MajorAiLanguage[]).map((lang) => {
                  const isSupported = configuringCoach.supportedLanguages.includes(lang);
                  const isSelected = targetLang === lang;
                  return (
                    <button
                      key={lang}
                      disabled={!isSupported}
                      onClick={() => setTargetLang(lang)}
                      className={`min-h-[40px] p-2 rounded-2xl text-xs font-bold text-center border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-cyan-600 text-on-brand border-cyan-400 shadow-xs'
                          : isSupported
                            ? 'bg-teal-50/70 dark:bg-teal-500/10 border-teal-200/70 dark:border-teal-500/20 text-stone-800 dark:text-stone-300 hover:border-cyan-400'
                            : 'opacity-40 cursor-not-allowed bg-teal-50 dark:bg-teal-500/10 border-transparent text-stone-400'
                      }`}
                    >
                      {LANGUAGE_LABELS[lang]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Practice Goal / Scenario Selector */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-900 dark:text-white">
                Practice Goal / Scenario
              </label>
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {configuringCoach.practiceExamples.map((example, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => setSelectedScenarioGoal(example)}
                    className={`w-full min-h-[40px] p-2.5 rounded-2xl border text-left text-xs cursor-pointer transition-all flex items-center justify-between gap-2 ${
                      selectedScenarioGoal === example
                        ? 'bg-cyan-50 dark:bg-cyan-950/60 border-cyan-500 text-stone-900 dark:text-white font-bold ring-1 ring-cyan-500/30'
                        : 'bg-teal-50/70 dark:bg-teal-500/10 border-teal-200/70 dark:border-teal-500/20 text-stone-700 dark:text-stone-300 hover:border-cyan-400'
                    }`}
                  >
                    <span className="min-w-0 break-words">{example}</span>
                    {selectedScenarioGoal === example && (
                      <Check className="w-4 h-4 text-cyan-500 shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Difficulty Level */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-900 dark:text-white">
                Difficulty Level
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['Beginner', 'Intermediate', 'Advanced'] as const).map((level) => (
                  <button
                    key={level}
                    onClick={() => setDifficulty(level)}
                    className={`min-h-[40px] p-2 rounded-2xl text-[11px] font-bold text-center border transition-all cursor-pointer ${
                      difficulty === level
                        ? 'bg-teal-600 text-on-brand border-teal-400 shadow-xs'
                        : 'bg-teal-50/70 dark:bg-teal-500/10 border-teal-200/70 dark:border-teal-500/20 text-stone-800 dark:text-stone-300'
                    }`}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>

            {/* Session Duration & Free Plan Notice */}
            <div className="p-3 rounded-2xl bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-200 dark:border-cyan-800/60 text-xs text-cyan-800 dark:text-cyan-200 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-cyan-700 dark:text-cyan-300">
                <Clock className="w-4 h-4 shrink-0" />
                <span>Session Duration: 2 Minutes (Free Plan)</span>
              </div>
              <p className="text-[11px] text-cyan-700/80 dark:text-cyan-300/80 leading-relaxed">
                You get a visible countdown, live transcript, and a full pronunciation score with
                coach recommendations when the session ends.
              </p>
            </div>

            {/* Start Button */}
            <button
              onClick={handleStartSession}
              className="w-full min-h-[50px] py-3 rounded-2xl bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-500 hover:to-cyan-500 text-white font-display font-black text-sm flex items-center justify-center gap-2 cursor-pointer shadow-lg active:scale-98 transition-all"
            >
              <Mic className="w-4 h-4" />
              <span>Start 2-Minute Voice Session</span>
            </button>
          </div>
        </div>
      )}

      {builderOpen && (
        <CustomBotBuilderModal
          initialAgent={editingBot}
          defaultScope="voice"
          onClose={() => {
            setBuilderOpen(false);
            setEditingBot(null);
          }}
        />
      )}

      {settingsOpen && <AgentSettingsSheet onClose={() => setSettingsOpen(false)} />}
    </div>
  );
};
