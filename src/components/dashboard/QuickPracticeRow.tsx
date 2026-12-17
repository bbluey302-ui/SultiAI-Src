import React from 'react';
import { Languages, Brain, MessageSquare, Mic, ArrowRight } from 'lucide-react';
import { sounds } from '../../utils/soundEffects';

interface QuickPracticeRowProps {
  onStartTranslator: () => void;
  onStartVocabulary: () => void;
  onStartChat: () => void;
  onStartVoice?: () => void;
}

interface PracticeItem {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  actionLabel: string;
  onPress: () => void;
}

const CARD_CLASS =
  'group w-full flex items-center gap-3 rounded-2xl border border-teal-200 dark:border-teal-500/30 bg-teal-50/80 dark:bg-teal-950/60 px-3.5 py-3 text-left shadow-2xs transition-all duration-150 hover:border-teal-300 dark:hover:border-teal-400/50 hover:bg-teal-50 dark:hover:bg-teal-950/60 hover:shadow-md hover:-translate-y-px active:scale-[0.98] active:bg-teal-100/70 dark:active:bg-teal-900/50 cursor-pointer';

const ICON_CLASS =
  'w-9 h-9 rounded-xl bg-teal-100 dark:bg-teal-900/60 text-teal-700 dark:text-teal-300 border border-teal-200/60 dark:border-teal-500/40 flex items-center justify-center shrink-0';

const ACTION_CLASS =
  'flex shrink-0 items-center gap-1 rounded-full bg-teal-600 dark:bg-teal-500 px-3.5 py-1.5 text-[11px] font-black text-on-brand shadow-sm transition-all group-hover:bg-teal-700 dark:group-hover:bg-teal-400 group-hover:shadow-md';

export const QuickPracticeRow: React.FC<QuickPracticeRowProps> = ({
  onStartTranslator,
  onStartVocabulary,
  onStartChat,
  onStartVoice,
}) => {
  const items: PracticeItem[] = [
    {
      title: 'Text Translator',
      subtitle: 'English · Bisaya · Filipino',
      icon: <Languages className="w-4 h-4" />,
      actionLabel: 'Translate',
      onPress: onStartTranslator,
    },
    {
      title: 'Words',
      subtitle: '3 min nga flashcards',
      icon: <Brain className="w-4 h-4" />,
      actionLabel: 'Practice',
      onPress: onStartVocabulary,
    },
    {
      title: 'Sulti Chat',
      subtitle: 'Kauban sa Bisaya',
      icon: <MessageSquare className="w-4 h-4" />,
      actionLabel: 'Chat',
      onPress: onStartChat,
    },
    ...(onStartVoice
      ? [
          {
            title: 'Voice Agent',
            subtitle: 'AI coach nga mo-listen nimo',
            icon: <Mic className="w-4 h-4" />,
            actionLabel: 'Speak',
            onPress: onStartVoice,
          },
        ]
      : []),
  ];

  return (
    <div className="pt-1 pb-4">
      <div className="space-y-2">
        {items.map((item) => (
          <button
            key={item.title}
            type="button"
            onClick={() => {
              sounds.playTap();
              item.onPress();
            }}
            className={CARD_CLASS}
          >
            <span className={ICON_CLASS}>{item.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-display font-bold text-sm text-stone-900 dark:text-white leading-tight">
                {item.title}
              </span>
              <span className="block text-[11px] text-stone-500 dark:text-stone-400 font-normal mt-0.5 truncate">
                {item.subtitle}
              </span>
            </span>
            <span className={ACTION_CLASS}>
              {item.actionLabel}
              <ArrowRight className="w-3 h-3" />
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};
