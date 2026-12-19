import React, { useState } from 'react';
import { Sparkles, Volume2 } from 'lucide-react';
import { UserProfile, Lesson, DayActivity } from '../types';
import { speakBisaya } from '../utils/audio';
import { sounds } from '../utils/soundEffects';
import { LearnerActivityMonth } from '../services/activityService';

// Modular Dashboard Subcomponents
import { QuickPracticeRow } from './dashboard/QuickPracticeRow';
import { Watch, ChevronRight, Camera, Map } from 'lucide-react';
import { ProgressSnapshot } from './dashboard/ProgressSnapshot';
import { LiveTranslationCard } from './dashboard/LiveTranslationCard';

interface HomeScreenProps {
  profile: UserProfile;
  weeklyActivity?: DayActivity[];
  monthActivity?: LearnerActivityMonth;
  nextLesson: Lesson;
  onStartLesson: (lesson: Lesson) => void;
  onOpenSulti: (prefillPrompt?: string) => void;
  onOpenSultiChat?: () => void;
  onOpenTextTranslator?: () => void;
  onOpenWords?: () => void;
  onOpenVoiceAgent?: () => void;
  onOpenWearableControlCenter?: () => void;
  onOpenLiveTranslation: () => void;
  onOpenScanner?: () => void;
  onOpenDialectMap?: () => void;
  onGoToLearn: () => void;
  onGoToProfile?: () => void;
  onUseStreakFreeze?: () => void;
  onOpenDialectModal?: () => void;
  onAwardReward?: (xp: number, gems: number, speechScore: number) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  profile,
  onOpenSulti,
  onOpenSultiChat,
  onOpenTextTranslator,
  onOpenWords,
  onOpenVoiceAgent,
  onOpenWearableControlCenter,
  onOpenLiveTranslation,
  onOpenScanner,
  onOpenDialectMap,
  onGoToLearn,
  onGoToProfile,
}) => {
  const [isPlayingExpression, setIsPlayingExpression] = useState(false);

  const handlePlayExpression = async () => {
    setIsPlayingExpression(true);
    sounds.playTap();
    await speakBisaya('Kaya ra na nimo! Ayaw kaluya.');
    setIsPlayingExpression(false);
  };

  return (
    <div className="pb-[calc(var(--nav-height)+env(safe-area-inset-bottom))] max-w-[480px] mx-auto relative select-none">
      {/* ZONE 3: REAL-WORLD COMMUNICATION */}
      <LiveTranslationCard onStart={onOpenLiveTranslation} />

      {/* ZONE 4: QUICK PRACTICE ROW */}
      <QuickPracticeRow
        onStartTranslator={() => (onOpenTextTranslator ? onOpenTextTranslator() : onOpenSulti())}
        onStartVocabulary={() => (onOpenWords ? onOpenWords() : onGoToLearn())}
        onStartChat={() => (onOpenSultiChat ? onOpenSultiChat() : onOpenSulti())}
        onStartVoice={onOpenVoiceAgent}
      />

      {/* WEARABLE + SCANNER TOOL CARDS */}
      <div className="pt-1 pb-4 space-y-2 border-b border-line">
        {/* COMPACT WEARABLE CONTROL CENTER SHORTCUT */}
        {onOpenWearableControlCenter && (
          <button
            type="button"
            onClick={onOpenWearableControlCenter}
            className="group w-full flex items-center gap-3 rounded-2xl border border-teal-200 dark:border-teal-500/30 bg-teal-50/80 dark:bg-teal-950/60 px-3.5 py-3 text-left shadow-2xs transition-all duration-150 hover:border-teal-300 dark:hover:border-teal-400/50 hover:bg-teal-50 dark:hover:bg-teal-950/60 hover:shadow-md hover:-translate-y-px active:scale-[0.98] active:bg-teal-100/70 dark:active:bg-teal-900/50 cursor-pointer"
          >
            <span className="w-9 h-9 rounded-xl bg-teal-100 dark:bg-teal-900/60 text-teal-700 dark:text-teal-300 border border-teal-200/60 dark:border-teal-500/40 flex items-center justify-center shrink-0">
              <Watch className="w-4 h-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-display font-bold text-sm text-stone-900 dark:text-white leading-tight">
                Wearable Control Center
              </span>
              <span className="block text-[11px] text-stone-500 dark:text-stone-400 font-normal mt-0.5 truncate">
                I-set ang watch orb, clock, ug Sulti AI
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-1 rounded-full bg-teal-600 dark:bg-teal-500 px-3.5 py-1.5 text-[11px] font-black text-on-brand shadow-sm transition-all group-hover:bg-teal-700 dark:group-hover:bg-teal-400 group-hover:shadow-md">
              Open
              <ChevronRight className="w-3 h-3" />
            </span>
          </button>
        )}

        {/* CAMERA SCANNER SHORTCUT */}
        {onOpenScanner && (
          <button
            type="button"
            onClick={() => {
              sounds.playTap();
              onOpenScanner();
            }}
            className="group w-full flex items-center gap-3 rounded-2xl border border-teal-200 dark:border-teal-500/30 bg-teal-50/80 dark:bg-teal-950/60 px-3.5 py-3 text-left shadow-2xs transition-all duration-150 hover:border-teal-300 dark:hover:border-teal-400/50 hover:bg-teal-50 dark:hover:bg-teal-950/60 hover:shadow-md hover:-translate-y-px active:scale-[0.98] active:bg-teal-100/70 dark:active:bg-teal-900/50 cursor-pointer"
          >
            <span className="w-9 h-9 rounded-xl bg-teal-100 dark:bg-teal-900/60 text-teal-700 dark:text-teal-300 border border-teal-200/60 dark:border-teal-500/40 flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-display font-bold text-sm text-stone-900 dark:text-white leading-tight">
                Scan &amp; Translate
              </span>
              <span className="block text-[11px] text-stone-500 dark:text-stone-400 font-normal mt-0.5 truncate">
                Itud ang camera sa text — OCR ug translate
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-1 rounded-full bg-teal-600 dark:bg-teal-500 px-3.5 py-1.5 text-[11px] font-black text-on-brand shadow-sm transition-all group-hover:bg-teal-700 dark:group-hover:bg-teal-400 group-hover:shadow-md">
              Scan
              <ChevronRight className="w-3 h-3" />
            </span>
          </button>
        )}

        {/* PHILIPPINE DIALECT MAP SHORTCUT */}
        {onOpenDialectMap && (
          <button
            type="button"
            onClick={() => {
              sounds.playTap();
              onOpenDialectMap();
            }}
            className="group w-full flex items-center gap-3 rounded-2xl border border-teal-200 dark:border-teal-500/30 bg-teal-50/80 dark:bg-teal-950/60 px-3.5 py-3 text-left shadow-2xs transition-all duration-150 hover:border-teal-300 dark:hover:border-teal-400/50 hover:bg-teal-50 dark:hover:bg-teal-950/60 hover:shadow-md hover:-translate-y-px active:scale-[0.98] active:bg-teal-100/70 dark:active:bg-teal-900/50 cursor-pointer"
          >
            <span className="w-9 h-9 rounded-xl bg-teal-100 dark:bg-teal-900/60 text-teal-700 dark:text-teal-300 border border-teal-200/60 dark:border-teal-500/40 flex items-center justify-center shrink-0">
              <Map className="w-4 h-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-display font-bold text-sm text-stone-900 dark:text-white leading-tight">
                Dialect Map
              </span>
              <span className="block text-[11px] text-stone-500 dark:text-stone-400 font-normal mt-0.5 truncate">
                Philippine dialects by region
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-1 rounded-full bg-teal-600 dark:bg-teal-500 px-3.5 py-1.5 text-[11px] font-black text-on-brand shadow-sm transition-all group-hover:bg-teal-700 dark:group-hover:bg-teal-400 group-hover:shadow-md">
              Explore
              <ChevronRight className="w-3 h-3" />
            </span>
          </button>
        )}
      </div>

      {/* ZONE 5: PROGRESS SNAPSHOT */}
      <ProgressSnapshot
        speechAccuracy={profile.speechScoreAverage}
        vocabularyCount={profile.vocabularyMastered}
        lessonsCompleted={profile.completedLessons.length}
        totalLessons={20}
        xp={profile.xp}
        onViewProgress={() => onGoToProfile?.()}
      />

      {/* CULTURAL EXPRESSION OF THE DAY — soft teal/mint card (matches Progress & Scanner) */}
      <div className="pt-5">
        <div className="relative overflow-hidden rounded-none sm:rounded-2xl border-x-0 sm:border-x border-teal-200/70 dark:border-teal-500/20 bg-gradient-to-br from-teal-50/90 via-white to-cyan-50/60 dark:from-teal-950/30 dark:via-elevated dark:to-cyan-950/20 px-4 min-[360px]:px-5 py-4 shadow-2xs space-y-3">
          <div
            className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-teal-400/10 blur-2xl"
            aria-hidden
          />

          <div className="relative z-10 flex items-center justify-between">
            <div className="flex items-center gap-1.5 min-w-0">
              <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <span className="font-display font-black text-stone-900 dark:text-white text-xs truncate">
                Bisaya Expression of the Day
              </span>
            </div>
            <button
              onClick={handlePlayExpression}
              disabled={isPlayingExpression}
              className={`p-1.5 rounded-xl min-h-[36px] min-w-[36px] flex items-center justify-center transition-all cursor-pointer active:scale-[0.98] ${
                isPlayingExpression
                  ? 'bg-teal-100 dark:bg-teal-900/60 text-teal-700 dark:text-teal-300 animate-pulse'
                  : 'bg-white/80 dark:bg-white/10 border border-teal-200/80 dark:border-teal-400/30 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-500/20 hover:border-teal-300 dark:hover:border-teal-400/50'
              }`}
              title="Listen to native audio"
            >
              <Volume2 className="w-4 h-4" />
            </button>
          </div>

          <div className="relative z-10 space-y-0.5">
            <div className="text-xs font-black text-stone-900 dark:text-white font-display">
              "Kaya ra na nimo! Ayaw kaluya."
            </div>
            <div className="text-[11px] text-stone-500 dark:text-stone-400 italic">
              "You can do it! Don't lose heart."
            </div>
            <p className="text-[10px] text-stone-500 dark:text-stone-400 leading-relaxed pt-1">
              <span className="font-bold text-teal-700 dark:text-teal-300">
                Cultural Etiquette:
              </span>{' '}
              Warm encouragement common before tests and challenges in Mindanao and Central Visayas.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
