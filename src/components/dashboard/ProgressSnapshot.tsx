import React from 'react';
import { ChevronRight, Mic, BookOpen, CheckCircle, Zap } from 'lucide-react';
import { sounds } from '../../utils/soundEffects';

interface ProgressSnapshotProps {
  speechAccuracy: number;
  vocabularyCount: number;
  lessonsCompleted: number;
  totalLessons?: number;
  xp: number;
  onViewProgress: () => void;
}

export const ProgressSnapshot: React.FC<ProgressSnapshotProps> = ({
  speechAccuracy,
  vocabularyCount,
  lessonsCompleted,
  totalLessons = 20,
  xp,
  onViewProgress,
}) => {
  const lessonRatio = Math.min(1, lessonsCompleted / Math.max(1, totalLessons));
  const vocabRatio = Math.min(1, vocabularyCount / 60);
  const xpRatio = Math.min(1, xp / 1000);

  const handleClick = () => {
    sounds.playTap();
    onViewProgress();
  };

  return (
    <div className="py-4">
      <div className="relative overflow-hidden rounded-2xl border border-teal-200/70 dark:border-teal-500/20 bg-gradient-to-br from-teal-50/90 via-white to-cyan-50/60 dark:from-teal-950/30 dark:via-[#1B3242] dark:to-cyan-950/20 p-4 shadow-2xs space-y-3">
        {/* Soft ambient glow — echoes the greeting hero */}
        <div
          className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-teal-400/10 blur-2xl"
          aria-hidden
        />
        <div className="relative z-10 flex items-center justify-between">
          <span className="font-display font-bold text-teal-900 dark:text-teal-100 text-sm tracking-tight">
            Your Progress
          </span>
          <button
            onClick={handleClick}
            className="flex shrink-0 items-center gap-1 rounded-full border border-teal-200/80 dark:border-teal-400/30 bg-teal-50 dark:bg-teal-500/15 px-3 py-1.5 text-[11px] font-bold text-teal-700 dark:text-teal-300 transition-all duration-150 hover:bg-teal-100 dark:hover:bg-teal-500/25 hover:border-teal-300 dark:hover:border-teal-400/50 active:scale-[0.97] cursor-pointer"
          >
            <span>View Analytics</span>
            <ChevronRight className="w-3 h-3" />
          </button>
        </div>

        <div className="space-y-3 pt-1">
          {/* Metric 1: Speaking Accuracy (Whisper) */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-stone-600 dark:text-stone-300 font-normal flex items-center gap-1.5">
                <Mic className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                Speaking Accuracy
              </span>
              <span className="font-mono font-bold text-stone-900 dark:text-white">
                {speechAccuracy}%
              </span>
            </div>
            <div className="w-full bg-teal-100/70 dark:bg-white/10 rounded-full h-2 p-0.5 overflow-hidden">
              <div
                className="bg-teal-500 h-full rounded-full transition-all duration-700"
                style={{ width: `${speechAccuracy}%` }}
              />
            </div>
          </div>

          {/* Metric 2: Vocabulary Learned */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-stone-600 dark:text-stone-300 font-normal flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                Vocabulary Mastered
              </span>
              <span className="font-mono font-bold text-stone-900 dark:text-white">
                {vocabularyCount} words
              </span>
            </div>
            <div className="w-full bg-teal-100/70 dark:bg-white/10 rounded-full h-2 p-0.5 overflow-hidden">
              <div
                className="bg-gradient-to-r from-teal-500 to-cyan-500 h-full rounded-full transition-all duration-700"
                style={{ width: `${Math.round(vocabRatio * 100)}%` }}
              />
            </div>
          </div>

          {/* Metric 3: Lessons Completed */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-stone-600 dark:text-stone-300 font-normal flex items-center gap-1.5">
                <CheckCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Curriculum Units
              </span>
              <span className="font-mono font-bold text-stone-900 dark:text-white">
                {lessonsCompleted} / {totalLessons}
              </span>
            </div>
            <div className="w-full bg-teal-100/70 dark:bg-white/10 rounded-full h-2 p-0.5 overflow-hidden">
              <div
                className="bg-emerald-500 h-full rounded-full transition-all duration-700"
                style={{ width: `${Math.round(lessonRatio * 100)}%` }}
              />
            </div>
          </div>

          {/* Metric 4: Total XP */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-stone-600 dark:text-stone-300 font-normal flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                Total XP Accumulated
              </span>
              <span className="font-mono font-bold text-stone-900 dark:text-white">{xp} XP</span>
            </div>
            <div className="w-full bg-teal-100/70 dark:bg-white/10 rounded-full h-2 p-0.5 overflow-hidden">
              <div
                className="bg-gradient-to-r from-amber-500 to-amber-400 h-full rounded-full transition-all duration-700"
                style={{ width: `${Math.round(xpRatio * 100)}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
