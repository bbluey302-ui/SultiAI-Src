import React from 'react';
import { LearningLanguage } from '../../utils/language';
import { sounds } from '../../utils/soundEffects';

export const LEARNING_LANGUAGE_OPTIONS: Array<{
  id: LearningLanguage;
  label: string;
  flag: string;
}> = [
  { id: 'cebuano', label: 'Bisaya', flag: '🇵🇭' },
  { id: 'filipino', label: 'Filipino', flag: '🇵🇭' },
  { id: 'english', label: 'English', flag: '🇺🇸' },
];

interface LearningLanguageSelectorProps {
  value: LearningLanguage;
  onChange: (lang: LearningLanguage) => void;
  className?: string;
}

/**
 * Tiny inline flags so the selector renders identically on platforms whose
 * emoji font collapses flag sequences into "PH"/"US" letter pairs.
 */
export const LanguageFlag: React.FC<{ id: LearningLanguage }> = ({ id }) => {
  if (id === 'english') {
    return (
      <svg
        viewBox="0 0 20 14"
        className="h-[13px] w-[18px] shrink-0 overflow-hidden rounded-[2px] ring-1 ring-black/10 dark:ring-white/20"
        aria-hidden
      >
        <rect width="20" height="14" fill="#fff" />
        {[0, 2, 4, 6, 8, 10, 12].map((y) => (
          <rect key={y} y={y} width="20" height="1.6" fill="#B22234" />
        ))}
        <rect width="8.5" height="7.5" fill="#3C3B6E" />
        <g fill="#fff">
          <circle cx="1.8" cy="1.6" r="0.45" />
          <circle cx="4.2" cy="1.6" r="0.45" />
          <circle cx="6.6" cy="1.6" r="0.45" />
          <circle cx="3" cy="3.6" r="0.45" />
          <circle cx="5.4" cy="3.6" r="0.45" />
          <circle cx="1.8" cy="5.6" r="0.45" />
          <circle cx="4.2" cy="5.6" r="0.45" />
          <circle cx="6.6" cy="5.6" r="0.45" />
        </g>
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 20 14"
      className="h-[13px] w-[18px] shrink-0 overflow-hidden rounded-[2px] ring-1 ring-black/10 dark:ring-white/20"
      aria-hidden
    >
      <rect width="20" height="7" fill="#0038A8" />
      <rect y="7" width="20" height="7" fill="#CE1126" />
      <path d="M0 0 L8 7 L0 14 Z" fill="#fff" />
      <circle cx="2.4" cy="7" r="1.1" fill="#FCD116" />
      <circle cx="2.4" cy="7" r="0.45" fill="#CE1126" />
    </svg>
  );
};

/**
 * Canonical Learning Language selector.
 *
 * Used by the Sulti AI dashboard, the Curriculum Hub, and the Language Journey
 * so all three surfaces share the same structure, labels, and behaviour.
 * A single sliding indicator keeps the active language obvious without
 * adding another row of chips.
 */
export const LearningLanguageSelector: React.FC<LearningLanguageSelectorProps> = ({
  value,
  onChange,
  className = '',
}) => {
  const activeIndex = Math.max(
    0,
    LEARNING_LANGUAGE_OPTIONS.findIndex((option) => option.id === value)
  );

  return (
    <section className={`space-y-2 ${className}`}>
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span className="text-xs font-semibold text-muted">Learning language</span>
        <span className="text-xs text-muted">Tap to switch</span>
      </div>

      <div
        role="group"
        aria-label="Learning language"
        className="relative grid h-[52px] grid-cols-3 rounded-full border border-teal-200/70 dark:border-teal-500/25 bg-teal-50/80 dark:bg-teal-950/50 p-1"
      >
        <span
          aria-hidden
          className="segmented-indicator pointer-events-none absolute inset-y-1 left-1 w-[calc((100%_-_8px)/3)] rounded-full bg-brand shadow-[var(--shadow-1)] transition-transform duration-200 ease-out"
          style={{ transform: `translateX(${activeIndex * 100}%)` }}
        />

        {LEARNING_LANGUAGE_OPTIONS.map((lang) => {
          const active = lang.id === value;
          return (
            <button
              key={lang.id}
              type="button"
              onClick={() => {
                sounds.playTap();
                onChange(lang.id);
              }}
              aria-pressed={active}
              className={`relative z-10 flex h-11 min-h-11 items-center justify-center gap-1.5 rounded-full text-xs font-bold transition-all active:scale-[0.95] ${
                active ? 'text-on-brand' : 'text-muted hover:text-ink'
              }`}
            >
              <LanguageFlag id={lang.id} />
              <span>{lang.label}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
