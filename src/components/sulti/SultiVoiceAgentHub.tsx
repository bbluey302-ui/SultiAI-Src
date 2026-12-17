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
  Settings2,
  Bot,
  Pencil,
  Globe2,
  ChevronDown,
} from 'lucide-react';
import { AiCoach, AiCoachId, AiVoiceSession, MajorAiLanguage } from '../../types/aiHub';
import { AI_COACHES } from '../../data/aiCoachesData';
import { resolveCoach, useCustomCoaches } from '../../services/customAgentsService';
import { AgentSettingsSheet } from './AgentSettingsSheet';
import { CustomBotBuilderModal } from './CustomBotBuilderModal';
import { MicDeviceSelector } from '../shared/MicDeviceSelector';
import { LanguageSelectorModal } from './LanguageSelectorModal';
import { getLanguageById } from '../../data/languageCatalog';
import { sounds } from '../../utils/soundEffects';

interface SultiVoiceAgentHubProps {
  currentLanguage: string;
  recentSessions?: AiVoiceSession[];
  onBackToHub: () => void;
  onStartVoiceSession: (config: {
    coachId: AiCoachId;
    /** Catalog language id — majors or any TTS-capable catalog language. */
    targetLanguage: string;
    scenarioTitle: string;
    difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  }) => void;
}

const LANGUAGE_LABELS: Record<string, string> = {
  cebuano: 'Bisaya',
  filipino: 'Filipino',
  english: 'English',
};

/** Quick-select majors shown as buttons; everything else uses the catalog picker. */
const MAJOR_LANGUAGE_IDS: MajorAiLanguage[] = ['cebuano', 'filipino', 'english'];

const languageLabel = (id: string): string =>
  LANGUAGE_LABELS[id] ?? getLanguageById(id)?.name ?? id;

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
  const [targetLang, setTargetLang] = useState<string>(currentLanguage);
  const [langPickerOpen, setLangPickerOpen] = useState(false);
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

    return {
      sessions: finished.length,
      minutes: totalSeconds > 0 ? Math.max(1, Math.round(totalSeconds / 60)) : 0,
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
      <div className="-mx-4 min-[360px]:-mx-5 rounded-none sm:rounded-2xl border border-x-0 sm:border-x border-line bg-elevated shadow-sm p-4 min-[360px]:px-5 space-y-3">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={() => {
              sounds.playTap();
              onBackToHub();
            }}
            className="-ml-1 inline-flex min-h-9 items-center gap-1.5 rounded-lg px-1 text-xs font-bold text-muted transition-colors hover:text-ink cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 text-brand" />
            <span>Sulti Hub</span>
          </button>

          <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-line bg-surface text-muted font-mono text-[9.5px] font-bold whitespace-nowrap">
              <Clock className="w-3 h-3 shrink-0 text-brand" />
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
              className="min-h-[34px] min-w-[34px] rounded-lg border border-line bg-surface text-muted hover:text-ink hover:border-brand/40 flex items-center justify-center cursor-pointer active:scale-95 transition-all"
            >
              <Settings2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Screen title */}
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-black text-ink leading-tight">
            Voice Agent
          </h1>
          <p className="text-xs text-muted font-medium mt-0.5">
            Practice with a coach, or create your own custom bot.
          </p>
        </div>

        {/* Mode bar: practice (active) + create a bot action */}
        <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface p-1">
          <button
            type="button"
            className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-[11px] font-black bg-brand text-on-brand shadow-sm"
          >
            <Mic className="h-3.5 w-3.5" />
            AI Conversation Practice
          </button>
          <button
            type="button"
            onClick={() => openBuilder(null)}
            className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-[11px] font-black bg-elevated text-ink border border-line hover:border-brand/40 transition-all cursor-pointer active:scale-[0.97]"
          >
            <Bot className="h-3.5 w-3.5" />
            Create a Bot
          </button>
        </div>

        {/* Microphone input picker — applies to every voice session */}
        <MicDeviceSelector />

        {/* Live studio strip + compact stats — divided rows inside the same card */}
        <div className="border-t border-line pt-3 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-brand/25 bg-brand/10 text-brand text-[9.5px] font-mono font-black uppercase tracking-wider">
                <Volume2 className="w-3 h-3" />
                <span>Live Voice Studio</span>
              </div>
              <h2 className="font-display font-black text-sm text-ink mt-2">
                Ready to speak, loud and proud
              </h2>
              <p className="text-[11px] text-muted leading-snug mt-0.5">
                Live transcript · pronunciation score · coach feedback
              </p>
            </div>

            <span className="shrink-0 flex h-11 w-11 items-center justify-center rounded-2xl border border-brand/25 bg-brand/10 text-brand">
              <Mic className="h-5 w-5" />
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-line bg-surface p-2.5 text-center">
              <div className="flex items-center justify-center gap-1 text-[9px] font-mono font-bold uppercase tracking-wider text-muted">
                <Mic className="w-3 h-3" />
                <span>Sessions</span>
              </div>
              <div className="text-lg font-black font-mono text-ink leading-tight">
                {sessionStats.sessions}
              </div>
            </div>

            <div className="rounded-xl border border-line bg-surface p-2.5 text-center">
              <div className="flex items-center justify-center gap-1 text-[9px] font-mono font-bold uppercase tracking-wider text-muted">
                <Clock className="w-3 h-3" />
                <span>Minutes</span>
              </div>
              <div className="text-lg font-black font-mono text-brand leading-tight">
                {sessionStats.minutes}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Coach directory */}
      <section className="space-y-2.5">
        <div className="flex items-end justify-between gap-2">
          <div>
            <h2 className="font-display font-black text-sm text-ink">Choose your voice coach</h2>
            <p className="text-[10.5px] text-muted">
              {filteredCoaches.length} of {voiceCoaches.length} coaches available
            </p>
          </div>
          <span className="text-[9.5px] font-mono font-bold uppercase tracking-wider text-muted bg-surface border border-line px-2 py-1 rounded-lg">
            Tap to start
          </span>
        </div>

        {/* Coach cards */}
        {filteredCoaches.length === 0 ? (
          <div className="p-6 text-center rounded-2xl bg-elevated border border-line space-y-2">
            <div className="w-11 h-11 rounded-2xl bg-brand/10 text-brand border border-brand/25 flex items-center justify-center mx-auto">
              <Mic className="w-5 h-5" />
            </div>
            <p className="text-sm font-bold text-ink">No coaches available right now</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredCoaches.map((coach) => {
              const matchesCurrentLanguage = coach.supportedLanguages.includes(
                currentLanguage as MajorAiLanguage
              );

              return (
                <article className="p-3.5 rounded-2xl bg-elevated border border-line shadow-sm space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="relative shrink-0">
                      <img
                        src={coach.avatar}
                        alt={coach.name}
                        className="w-14 h-14 rounded-2xl object-cover border border-line"
                      />
                      <span className="absolute -bottom-1 -right-1 text-[12px] leading-none bg-surface border border-line px-1 py-0.5 rounded-md shadow-xs">
                        {coach.flag}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      {/* Name gets its own full-width line so it never truncates */}
                      <h3 className="font-display font-black text-[15px] leading-tight text-ink break-words">
                        {coach.name}
                      </h3>

                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-brand/10 text-brand border border-brand/25">
                          {coach.role}
                        </span>
                        {coach.isCustom && (
                          <span className="text-[9px] font-mono font-black uppercase tracking-wider px-1.5 py-0.5 rounded-lg bg-surface text-muted border border-line">
                            Your bot
                          </span>
                        )}
                        {matchesCurrentLanguage && (
                          <span className="text-[9px] font-mono font-black uppercase tracking-wider px-1.5 py-0.5 rounded-lg bg-surface text-muted border border-line">
                            {LANGUAGE_LABELS[currentLanguage]} ready
                          </span>
                        )}
                      </div>

                      <p className="mt-1.5 text-[11px] font-semibold text-brand leading-snug line-clamp-2">
                        {coach.specialty}
                      </p>
                    </div>
                  </div>

                  <p className="text-[11.5px] text-muted leading-relaxed line-clamp-2">
                    {coach.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {coach.supportedLanguages.map((language) => (
                      <span
                        key={language}
                        className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-lg border ${
                          language === currentLanguage
                            ? 'bg-brand/10 text-brand border-brand/30'
                            : 'bg-surface text-muted border-line'
                        }`}
                      >
                        {LANGUAGE_LABELS[language]}
                      </span>
                    ))}
                    <span className="ml-auto text-[9.5px] font-mono font-bold text-muted">
                      {coach.practiceExamples.length} scenarios
                    </span>
                  </div>

                  <button
                    onClick={() => handleOpenConfig(coach)}
                    aria-label={`Start a voice session with ${coach.name}`}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-brand hover:opacity-95 text-on-brand font-display font-black text-xs flex items-center justify-between gap-2 cursor-pointer active:scale-[0.98] transition-all shadow-sm"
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
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-surface text-muted border border-line text-[10px] font-black hover:text-ink hover:border-brand/40 transition-all cursor-pointer active:scale-[0.97]"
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
            <h2 className="font-display font-black text-sm text-ink flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-brand" />
              Recent voice sessions
            </h2>
            <span className="text-[10px] font-mono text-muted">{latestSessions.length} latest</span>
          </div>

          <div className="space-y-1.5">
            {latestSessions.map((session) => {
              const sessionCoach = resolveCoach(session.agentId);
              return (
                <div
                  key={session.id}
                  className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-elevated border border-line shadow-xs"
                >
                  <img
                    src={sessionCoach.avatar}
                    alt={sessionCoach.name}
                    className="w-9 h-9 rounded-xl object-cover shrink-0 border border-line"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11.5px] font-black text-ink truncate">
                        {sessionCoach.name}
                      </span>
                      {session.status === 'timeout' && (
                        <span className="shrink-0 text-[8.5px] font-mono font-bold uppercase tracking-wider px-1 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                          Timeout
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-muted truncate">
                      {session.scenarioTitle || 'Free speaking practice'}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-mono font-black text-brand">
                      {session.speechScoreAverage}%
                    </div>
                    <div className="text-[9px] font-mono text-muted">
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
          <div className="w-full max-w-md bg-elevated rounded-t-3xl sm:rounded-3xl border border-line p-4 sm:p-5 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-start justify-between gap-3 pb-2 border-b border-line">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={configuringCoach.avatar}
                  alt={configuringCoach.name}
                  className="w-11 h-11 rounded-2xl object-cover border border-line shrink-0"
                />
                <div className="min-w-0">
                  <h3 className="font-display font-black text-sm text-ink break-words">
                    {configuringCoach.name}
                  </h3>
                  <p className="text-[11px] text-brand font-semibold leading-snug break-words">
                    {configuringCoach.role} · {configuringCoach.specialty}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setConfiguringCoach(null)}
                aria-label="Close coach settings"
                className="shrink-0 w-8 h-8 rounded-full bg-surface border border-line text-muted hover:text-ink flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Target Language Selection — quick majors plus the full
                TTS-capable catalog via the searchable picker. */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-ink">Target Speaking Language</label>
              <div className="grid grid-cols-3 gap-2">
                {MAJOR_LANGUAGE_IDS.map((lang) => {
                  const isSupported = configuringCoach.supportedLanguages.includes(lang);
                  const isSelected = targetLang === lang;
                  return (
                    <button
                      key={lang}
                      disabled={!isSupported}
                      onClick={() => setTargetLang(lang)}
                      className={`min-h-[40px] p-2 rounded-xl text-xs font-bold text-center border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-brand text-on-brand border-transparent shadow-sm'
                          : isSupported
                            ? 'bg-surface border-line text-ink hover:border-brand/40'
                            : 'bg-surface border-dashed border-line text-ink/70 cursor-not-allowed'
                      }`}
                    >
                      {LANGUAGE_LABELS[lang]}
                    </button>
                  );
                })}
              </div>

              {/* Expanded catalog picker — shows the active selection when a
                  non-major language is chosen so it never looks unselected. */}
              <button
                type="button"
                onClick={() => {
                  sounds.playTap();
                  setLangPickerOpen(true);
                }}
                className={`w-full min-h-[40px] px-3 rounded-xl text-xs font-bold border flex items-center justify-between gap-2 transition-all cursor-pointer ${
                  MAJOR_LANGUAGE_IDS.includes(targetLang as MajorAiLanguage)
                    ? 'bg-surface border-line text-muted hover:border-brand/40 hover:text-ink'
                    : 'bg-brand/10 border-brand/40 text-brand'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Globe2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {MAJOR_LANGUAGE_IDS.includes(targetLang as MajorAiLanguage)
                      ? 'More languages…'
                      : languageLabel(targetLang)}
                  </span>
                </span>
                {MAJOR_LANGUAGE_IDS.includes(targetLang as MajorAiLanguage) ? (
                  <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Check className="w-4 h-4 shrink-0" />
                )}
              </button>
            </div>

            {/* Practice Goal / Scenario Selector */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-ink">Practice Goal / Scenario</label>
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {configuringCoach.practiceExamples.map((example, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => setSelectedScenarioGoal(example)}
                    className={`w-full min-h-[40px] p-2.5 rounded-xl border text-left text-xs cursor-pointer transition-all flex items-center justify-between gap-2 ${
                      selectedScenarioGoal === example
                        ? 'bg-brand/10 border-brand/50 text-ink font-bold'
                        : 'bg-surface border-line text-muted hover:border-brand/40 hover:text-ink'
                    }`}
                  >
                    <span className="min-w-0 break-words">{example}</span>
                    {selectedScenarioGoal === example && (
                      <Check className="w-4 h-4 text-brand shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Difficulty Level */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-ink">Difficulty Level</label>
              <div className="grid grid-cols-3 gap-2">
                {(['Beginner', 'Intermediate', 'Advanced'] as const).map((level) => (
                  <button
                    key={level}
                    onClick={() => setDifficulty(level)}
                    className={`min-h-[40px] p-2 rounded-xl text-[11px] font-bold text-center border transition-all cursor-pointer ${
                      difficulty === level
                        ? 'bg-brand text-on-brand border-transparent shadow-sm'
                        : 'bg-surface border-line text-ink hover:border-brand/40'
                    }`}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>

            {/* Session Duration & Free Plan Notice */}
            <div className="p-3 rounded-xl bg-brand/5 border border-brand/20 text-xs text-ink space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-brand">
                <Clock className="w-4 h-4 shrink-0" />
                <span>Session Duration: 2 Minutes (Free Plan)</span>
              </div>
              <p className="text-[11px] text-muted leading-relaxed">
                Live transcript and a full pronunciation score with coach recommendations when the
                session ends.
              </p>
            </div>

            {/* Start Button */}
            <button
              onClick={handleStartSession}
              className="w-full min-h-[50px] py-3 rounded-xl bg-brand hover:opacity-95 text-on-brand font-display font-black text-sm flex items-center justify-center gap-2 cursor-pointer shadow-sm active:scale-[0.98] transition-all"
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

      {/* Expanded voice-language picker — every catalog language the speech
          stack can both speak (TTS) and translate. Coach personas are
          multilingual, so any voice-capable language is a valid target. */}
      <LanguageSelectorModal
        open={langPickerOpen}
        title="Voice practice language"
        selectedId={targetLang}
        scope="philippine"
        selectionMode="voice"
        onSelect={(lang) => {
          sounds.playTap();
          setTargetLang(lang.id);
        }}
        onClose={() => setLangPickerOpen(false)}
      />
    </div>
  );
};
