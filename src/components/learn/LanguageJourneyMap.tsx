import React, { useMemo, useState } from 'react';
import { Check, Lock, Play, Sparkles, Trophy } from 'lucide-react';
import {
  JourneyLevel,
  JourneyChallenge,
  UserProfile,
  Lesson,
  Module,
  LearnerBadgeState,
  LearnerCertificateState,
} from '../../types';
import { ALL_LANGUAGE_PATHS } from '../../data/languageJourneyData';
import { LevelMasteryModal } from './LevelMasteryModal';
import { BadgesModal } from './BadgesModal';
import { sounds } from '../../utils/soundEffects';
import { mergeBadgeStates } from '../../utils/badges';
import { LearningLanguageSelector } from '../shared/LearningLanguageSelector';
import { useLearningLanguage } from '../../hooks/useLearningLanguage';

interface LanguageJourneyMapProps {
  profile?: UserProfile;
  completedLessons: string[];
  modules: Module[];
  onStartLesson: (lesson: Lesson) => void;
  onOpenSulti?: (prompt?: string) => void;
  onOpenCertificateModal?: () => void;
  badgeStates?: LearnerBadgeState[];
  certificate?: LearnerCertificateState | null;
}

export const LanguageJourneyMap: React.FC<LanguageJourneyMapProps> = ({
  profile,
  completedLessons,
  modules,
  onStartLesson,
  onOpenSulti,
  onOpenCertificateModal,
  badgeStates = [],
  certificate,
}) => {
  // Current active language path (shared with Sulti AI + Curriculum Hub)
  const [selectedLanguage, setSelectedLanguage] = useLearningLanguage();

  // Modals state
  const [inspectingLockedLevel, setInspectingLockedLevel] = useState<JourneyLevel | null>(null);
  const [showBadgesModal, setShowBadgesModal] = useState(false);

  const currentLanguageData = ALL_LANGUAGE_PATHS[selectedLanguage];
  const levels = currentLanguageData.levels;

  // Completion is server-owned. The Journey map only renders the snapshot it
  // receives from `completedLessons`; no local demo IDs or state can unlock a
  // level.
  const completedSet = useMemo(() => new Set(completedLessons), [completedLessons]);
  const isChallengeCompleted = (challengeId: string) => completedSet.has(challengeId);

  // Determine which challenge is currently active/in-progress
  let activeChallenge: JourneyChallenge | null = null;
  let activeLevel: JourneyLevel = levels[0];

  for (const lvl of levels) {
    for (const ch of lvl.challenges) {
      if (!isChallengeCompleted(ch.id)) {
        activeChallenge = ch;
        activeLevel = lvl;
        break;
      }
    }
    if (activeChallenge) break;
  }
  if (!activeChallenge) activeLevel = levels[levels.length - 1];

  // Level unlock logic based on mastery requirements
  const isLevelUnlocked = (lvl: JourneyLevel) => {
    if (lvl.levelNumber === 1) return true;
    if (lvl.levelNumber === 2) {
      const lvl1 = levels[0];
      return lvl1.challenges.every((challenge) => completedSet.has(challenge.id));
    }
    // For subsequent levels, check if the previous level is complete.
    const prevLvl = levels[lvl.levelNumber - 2];
    if (!prevLvl) return false;
    return prevLvl.challenges.every((challenge) => completedSet.has(challenge.id));
  };

  // Convert challenge into a playable Lesson format
  const handleLaunchChallenge = (challenge: JourneyChallenge, level: JourneyLevel) => {
    sounds.playTap();

    // Reuse matching curriculum activities when available, but the completion
    // ID must stay the Journey challenge ID so the server records the node the
    // learner actually tapped.
    const matchingModule = modules.find((m) =>
      m.lessons.some((l) => l.title.includes(challenge.title))
    );
    const matchingLesson = matchingModule?.lessons.find((l) => l.title.includes(challenge.title));

    const fallbackActivities: Lesson['activities'] = [
      {
        id: `act_${challenge.id}_1`,
        type: challenge.type === 'pronunciation' ? 'pronunciation_drill' : 'flashcard',
        prompt: challenge.targetPhrases?.[0]?.english
          ? `How do you express: "${challenge.targetPhrases[0].english}"?`
          : `Challenge Drill: ${challenge.title}`,
        promptBisaya: challenge.targetPhrases?.[0]?.native || challenge.title,
        phonetics: challenge.targetPhrases?.[0]?.phonetics || 'Natural Visayan cadence',
        explanation: challenge.description,
        culturalNote:
          'SULTI Companion evaluates both your pronunciation accuracy and situational etiquette.',
      },
      {
        id: `act_${challenge.id}_2`,
        type: 'sentence_assembly',
        prompt: 'Assemble the natural expression:',
        options: (challenge.targetPhrases?.[0]?.native || 'Maayong adlaw kaninyong tanan').split(
          ' '
        ),
        correctAnswer: challenge.targetPhrases?.[0]?.native || 'Maayong adlaw kaninyong tanan',
        explanation: 'Good work! Word order in Bisaya typically places the predicate first.',
      },
    ];

    const lessonForChallenge: Lesson = {
      ...(matchingLesson || {
        id: challenge.id,
        moduleId: 'mod_journey',
        title: challenge.title,
        titleBisaya: challenge.titleNative || challenge.title,
        description: challenge.description,
        level:
          level.levelNumber <= 2
            ? 'Beginner'
            : level.levelNumber <= 5
              ? 'Elementary'
              : 'Intermediate',
        xpReward: challenge.xpReward,
        estimatedMinutes: challenge.estimatedMinutes,
        activities: fallbackActivities,
      }),
      id: challenge.id,
      moduleId: 'mod_journey',
      title: challenge.title,
      titleBisaya: challenge.titleNative || matchingLesson?.titleBisaya || challenge.title,
      description: challenge.description,
      xpReward: challenge.xpReward,
      estimatedMinutes: challenge.estimatedMinutes,
      activities: matchingLesson?.activities?.length
        ? matchingLesson.activities
        : fallbackActivities,
    };

    onStartLesson(lessonForChallenge);
  };

  const userXp = profile?.xpByLanguage?.[selectedLanguage] ?? 0;
  const xpPercent =
    activeLevel.targetXp > 0
      ? Math.min(100, Math.max(0, Math.round((userXp / activeLevel.targetXp) * 100)))
      : 0;

  const displayBadges = mergeBadgeStates(badgeStates);
  const earnedBadgeCount = displayBadges.filter((badge) => badge.unlocked).length;
  const nextBadge = displayBadges.find((badge) => !badge.unlocked);
  const certificateReady = Boolean(certificate?.eligible || certificate?.code);

  // The static Journey data carries demo requirement counts. Derive the modal
  // checklist from the real completed set instead.
  const inspectedLevel = useMemo(() => {
    if (!inspectingLockedLevel) return null;
    const index = levels.findIndex((level) => level.id === inspectingLockedLevel.id);
    if (index <= 0) {
      return {
        ...inspectingLockedLevel,
        unlockRequirements: [],
      };
    }
    const previous = levels[index - 1];
    const done = previous.challenges.filter((challenge) => completedSet.has(challenge.id)).length;
    return {
      ...inspectingLockedLevel,
      unlockRequirements: [
        {
          id: `req_previous_${previous.id}`,
          label: `Complete ${previous.code}: ${previous.title}`,
          targetCount: previous.challenges.length,
          currentCount: done,
          completed: done >= previous.challenges.length,
          type: 'lessons' as const,
        },
      ],
    };
  }, [inspectingLockedLevel, levels, completedSet]);

  return (
    <div className="space-y-4 animate-in fade-in select-none">
      {/* ======================================================================= */}
      {/* ======================================================================= */}
      <div className="space-y-6 pt-2 px-4 min-[360px]:px-5">
        {levels.map((level) => {
          const unlocked = isLevelUnlocked(level);
          const levelCompleted = level.challenges.every((c) => isChallengeCompleted(c.id));

          return (
            <div key={level.id} className="space-y-4">
              {/* Level header */}
              <div className="flex items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm ${
                      unlocked
                        ? 'bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-500/30 text-teal-700 dark:text-teal-300'
                        : 'bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-white/5 text-stone-400'
                    }`}
                  >
                    {level.icon}
                  </span>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-mono font-black uppercase text-stone-400">
                        {level.code}
                      </span>
                      {levelCompleted && (
                        <span className="text-[9px] font-mono font-bold text-teal-600 dark:text-teal-400">
                          ✓ MASTERED
                        </span>
                      )}
                    </div>
                    <h3 className="font-display font-black text-sm text-stone-900 dark:text-white leading-tight truncate">
                      {level.title}
                    </h3>
                  </div>
                </div>

                {!unlocked ? (
                  <button
                    onClick={() => {
                      sounds.playTap();
                      setInspectingLockedLevel(level);
                    }}
                    className="flex shrink-0 items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/70 border border-amber-200 dark:border-amber-600/30 text-amber-900 dark:text-amber-300 text-[10px] font-mono font-bold cursor-pointer hover:bg-amber-100 dark:hover:bg-amber-900/50 active:scale-95 transition-all"
                  >
                    <Lock className="w-3 h-3" />
                    <span>Requirements</span>
                  </button>
                ) : (
                  <span className="shrink-0 text-[10px] font-mono font-bold text-stone-400">
                    +{level.targetXp} XP
                  </span>
                )}
              </div>

              {/* Challenges Stepping Path */}
              <div className="py-2 flex flex-col items-center gap-4 px-1">
                {level.challenges.map((challenge, cIdx) => {
                  const completed = isChallengeCompleted(challenge.id);
                  const isCurrent =
                    !completed &&
                    unlocked &&
                    (!level.challenges[cIdx - 1] ||
                      isChallengeCompleted(level.challenges[cIdx - 1].id));
                  const isLocked = !unlocked || (!completed && !isCurrent);

                  // Alternating zig-zag offset positions:
                  // center -> left -> right -> center
                  const offsetClasses = [
                    'self-center',
                    'self-start ml-6 sm:ml-12',
                    'self-center',
                    'self-end mr-6 sm:mr-12',
                    'self-center',
                  ][cIdx % 5];

                  return (
                    <div
                      key={challenge.id}
                      className={`relative z-10 flex flex-col items-center group ${offsetClasses}`}
                    >
                      {/* Step-to-step connector line bridging the gap from the previous node */}
                      {cIdx > 0 && (
                        <div
                          className={`w-0.5 h-4 -mt-4 rounded-full ${
                            isChallengeCompleted(level.challenges[cIdx - 1].id)
                              ? 'bg-teal-400 dark:bg-teal-600'
                              : 'bg-stone-200 dark:bg-stone-800'
                          }`}
                        />
                      )}

                      {/* Node Button */}
                      <button
                        onClick={() => {
                          if (isLocked) {
                            sounds.playError();
                            setInspectingLockedLevel(level);
                          } else {
                            handleLaunchChallenge(challenge, level);
                          }
                        }}
                        disabled={isLocked && !unlocked}
                        className={`w-14 h-14 rounded-full flex flex-col items-center justify-center font-display font-black text-sm transition-all duration-200 cursor-pointer shadow-md relative ${
                          completed
                            ? 'bg-teal-600 hover:bg-teal-500 text-on-brand border-4 border-teal-200 dark:border-teal-800 active:scale-95 shadow-teal-500/20'
                            : isCurrent
                              ? 'bg-amber-500 hover:bg-amber-400 text-white border-4 border-amber-200 dark:border-amber-700 animate-pulse scale-105 shadow-amber-500/30'
                              : 'bg-stone-200 dark:bg-stone-800 text-stone-400 border-4 border-stone-300 dark:border-stone-700 opacity-60'
                        }`}
                      >
                        {completed ? (
                          <Check className="w-6 h-6 stroke-[3]" />
                        ) : isCurrent ? (
                          <Play className="w-5 h-5 fill-white stroke-none translate-x-0.5" />
                        ) : (
                          <Lock className="w-4 h-4" />
                        )}
                      </button>

                      {/* Current Floating Marker */}
                      {isCurrent && (
                        <div className="absolute -top-7 px-2.5 py-0.5 rounded-full bg-amber-500 text-white font-mono font-black text-[10px] tracking-wider shadow-md animate-bounce flex items-center gap-1">
                          <Sparkles className="w-2.5 h-2.5" />
                          <span>START</span>
                        </div>
                      )}

                      {/* Node Label & XP badge */}
                      <div className="mt-1.5 text-center max-w-[150px]">
                        <span className="font-display font-bold text-[11px] leading-tight text-stone-800 dark:text-stone-200 block">
                          {challenge.orderNumber} {challenge.title}
                        </span>
                        <span className="text-[10px] font-mono text-stone-400 flex items-center justify-center gap-1">
                          <span>+{challenge.xpReward} XP</span>
                          <span>·</span>
                          <span className="capitalize">{challenge.type}</span>
                        </span>
                      </div>
                    </div>
                  );
                })}

                {/* Final Mastery Certificate Checkpoint at end of Journey */}
                {level.id === 'ceb_lvl_final' && onOpenCertificateModal && (
                  <div className="pt-4 self-center text-center space-y-2">
                    {certificateReady ? (
                      <button
                        onClick={() => {
                          sounds.playCelebration();
                          onOpenCertificateModal();
                        }}
                        className="px-6 py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600 text-white font-display font-black text-sm shadow-lg hover:scale-105 active:scale-95 transition-all flex items-center gap-2 mx-auto cursor-pointer"
                      >
                        <Trophy className="w-5 h-5" />
                        <span>
                          {certificate?.code
                            ? 'View Verified Certificate'
                            : 'Claim Verified Certificate'}
                        </span>
                      </button>
                    ) : (
                      <div className="mx-auto max-w-[280px] rounded-2xl border border-dashed border-stone-300 dark:border-white/15 bg-stone-50 dark:bg-stone-900/40 px-4 py-3 text-stone-500 dark:text-stone-400">
                        <div className="flex items-center justify-center gap-1.5 text-xs font-bold">
                          <Lock className="w-4 h-4" />
                          <span>Certificate locked</span>
                        </div>
                        <p className="mt-1 text-[10px] font-mono leading-relaxed">
                          Complete all {certificate?.totalChallenges || 41} Cebuano Journey
                          challenges to unlock a server-verified certificate.
                        </p>
                      </div>
                    )}
                    <p className="text-[10px] font-mono text-stone-400">
                      Issued only after the learner API confirms every Cebuano challenge.
                    </p>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* ======================================================================= */}
      {/* 2. SLIM JOURNEY HEADER, LANGUAGE SELECTOR & XP STATUS (bottom of path)     */}
      {/* ======================================================================= */}
      {/* LESSONS FOOTER — language, badges & XP in one structured card           */}
      {/* ======================================================================= */}
      <div>
        <div className="rounded-none sm:rounded-2xl border-x-0 sm:border-x border-line bg-surface px-4 min-[360px]:px-5 py-4 shadow-2xs space-y-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono font-black uppercase tracking-widest text-teal-700 dark:text-teal-400">
              Lessons
            </span>

            {/* Badges shortcut */}
            <button
              onClick={() => {
                sounds.playTap();
                setShowBadgesModal(true);
              }}
              className="px-2 py-1 rounded-full bg-amber-50 dark:bg-amber-950/70 border border-amber-200 dark:border-amber-600/30 text-amber-900 dark:text-amber-200 flex items-center gap-1 text-[10px] font-mono font-bold cursor-pointer hover:bg-amber-100 dark:hover:bg-amber-900/50 active:scale-[0.97] transition-all shrink-0"
              title="View Badges & Achievements"
            >
              <span>🏅</span>
              <span>
                {earnedBadgeCount}/{displayBadges.length}
              </span>
            </button>
          </div>

          {/* Shared Learning Language Selector */}
          <LearningLanguageSelector value={selectedLanguage} onChange={setSelectedLanguage} />

          {/* Compact Journey XP status strip */}
          <div className="pt-3 border-t border-line/70 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
              <span className="min-w-0 truncate font-black uppercase tracking-wider text-teal-700 dark:text-teal-400">
                {currentLanguageData.name.toUpperCase()} · {activeLevel.code} {activeLevel.title}
              </span>
              <span className="shrink-0 font-bold text-stone-500 dark:text-stone-400">
                {userXp} / {activeLevel.targetXp} XP ({xpPercent}%)
              </span>
            </div>

            <div className="h-1.5 w-full rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-teal-500 to-emerald-400 transition-all duration-500"
                style={{ width: `${xpPercent}%` }}
              />
            </div>

            <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
              <span className="min-w-0 truncate text-stone-400">Goal: {activeLevel.subtitle}</span>
              <span className="shrink-0 truncate font-bold text-amber-600 dark:text-amber-400">
                🏅 {nextBadge ? `Next: "${nextBadge.title}"` : 'All badges unlocked'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ======================================================================= */}
      {/* 3. MODALS (Level Mastery Requirements & Badges)                          */}
      {/* ======================================================================= */}
      <LevelMasteryModal
        isOpen={Boolean(inspectedLevel)}
        level={inspectedLevel}
        onClose={() => setInspectingLockedLevel(null)}
        onStartPrerequisiteLesson={() => {
          if (activeChallenge) {
            handleLaunchChallenge(activeChallenge, activeLevel);
          }
        }}
      />

      <BadgesModal
        isOpen={showBadgesModal}
        onClose={() => setShowBadgesModal(false)}
        userBadges={displayBadges}
      />
    </div>
  );
};
