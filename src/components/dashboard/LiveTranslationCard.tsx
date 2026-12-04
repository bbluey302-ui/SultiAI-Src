import React from 'react';
import { ArrowRight, Languages, Mic } from 'lucide-react';
import { sounds } from '../../utils/soundEffects';

interface LiveTranslationCardProps {
  onStart: () => void;
}

/**
 * Prominent Home entry point for real-world communication. Kept visually
 * separate from practice drills so learners can tell the two modes apart.
 */
export const LiveTranslationCard: React.FC<LiveTranslationCardProps> = ({ onStart }) => (
  <section className="relative overflow-hidden rounded-3xl border border-teal-400/30 bg-gradient-to-br from-teal-600 via-teal-500 to-cyan-500 p-4 text-white shadow-lg shadow-teal-900/10 dark:border-teal-300/20 dark:bg-gradient-to-br dark:from-[#062a31] dark:via-[#0a3a40] dark:to-[#0e4a4a] dark:shadow-[0_10px_36px_-12px_rgba(0,0,0,0.55)]">
    <div className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/15 blur-2xl dark:bg-white/5" />
    <div className="pointer-events-none absolute -bottom-12 -left-8 h-28 w-28 rounded-full bg-cyan-300/20 blur-2xl dark:bg-teal-300/10" />

    <div className="relative flex items-start gap-3">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/15 shadow-inner backdrop-blur-sm dark:border-white/15 dark:bg-white/10">
        <Languages className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[9px] font-black uppercase tracking-[0.14em] text-white/80">
            Sulti Live Translation
          </span>
          <span className="flex items-center gap-1 rounded-full border border-white/25 bg-white/15 px-1.5 py-0.5 font-mono text-[8px] font-black uppercase tracking-wider dark:border-white/15 dark:bg-white/10">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
            Live
          </span>
        </div>
        <h2 className="mt-1 font-display text-base font-black leading-tight">
          Talk to anyone, in any language
        </h2>
        <p className="mt-0.5 text-[11px] font-medium leading-snug text-white/85">
          Speak or pause between thoughts. Sulti translates each segment, explains the meaning,
          suggests a reply, and can read it aloud.
        </p>
      </div>
    </div>

    <p className="relative mt-3 text-[10px] font-semibold italic text-white/80">
      “Speak naturally. Understand each other.”
    </p>

    <button
      type="button"
      onClick={() => {
        sounds.playTap();
        onStart();
      }}
      className="relative mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-white px-3 text-xs font-black text-teal-700 shadow-sm transition-all active:scale-[0.98] dark:border dark:border-teal-300/30 dark:bg-[#052e33] dark:text-cyan-200 dark:shadow-[0_4px_18px_-6px_rgba(34,211,238,0.35)]"
    >
      <Mic className="h-4 w-4" />
      Start Live Translation
      <ArrowRight className="h-3.5 w-3.5" />
    </button>
  </section>
);
