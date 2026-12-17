import React from 'react';
import { ArrowRight, Mic } from 'lucide-react';
import { sounds } from '../../utils/soundEffects';

interface LiveTranslationCardProps {
  onStart: () => void;
}

/**
 * Home entry point for real-world communication. Primary action — tinted
 * surface + filled CTA so it reads as the main voice feature, while staying
 * the same compact footprint as the practice cards below it.
 */
export const LiveTranslationCard: React.FC<LiveTranslationCardProps> = ({ onStart }) => (
  <div className="pt-4 pb-1">
    <button
      type="button"
      onClick={() => {
        sounds.playTap();
        onStart();
      }}
      className="group w-full flex items-center gap-3 rounded-2xl border border-teal-200 dark:border-teal-500/30 bg-teal-50/80 dark:bg-teal-950/60 px-3.5 py-3 text-left shadow-2xs transition-all duration-150 hover:border-teal-300 dark:hover:border-teal-400/50 hover:bg-teal-50 dark:hover:bg-teal-950/60 hover:shadow-md active:scale-[0.98] active:bg-teal-100/70 dark:active:bg-teal-900/50 cursor-pointer"
    >
      <span className="w-9 h-9 rounded-xl bg-teal-100 dark:bg-teal-900/60 text-teal-700 dark:text-teal-300 border border-teal-200/60 dark:border-teal-500/40 flex items-center justify-center shrink-0">
        <Mic className="w-4 h-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="font-display font-bold text-sm text-stone-900 dark:text-white leading-tight">
            Live Translation
          </span>
          <span className="flex items-center gap-1 text-[9px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Live
          </span>
        </span>
        <span className="block text-[11px] text-stone-500 dark:text-stone-400 font-normal mt-0.5 truncate">
          Voice-to-voice · 46 languages
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-1 rounded-full bg-teal-600 dark:bg-teal-500 px-3.5 py-1.5 text-[11px] font-black text-on-brand shadow-sm transition-all group-hover:bg-teal-700 dark:group-hover:bg-teal-400 group-hover:shadow-md">
        Start
        <ArrowRight className="w-3 h-3" />
      </span>
    </button>
  </div>
);
