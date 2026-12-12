import React, { useMemo } from 'react';
import { BookOpenCheck, Camera, Languages, MessageSquare, Mic } from 'lucide-react';
import { AiConversation, AiVoiceSession, MajorAiLanguage } from '../../types/aiHub';
import { LearningLanguageSelector } from '../shared/LearningLanguageSelector';
import { AI_COACHES } from '../../data/aiCoachesData';
import { SultiGreetingHeader } from './SultiGreetingHeader';
import { ExperienceRow, ExperienceTile, FeaturedExperienceCard } from './ExperienceCard';
import { ContinueLearningCard } from './ContinueLearningCard';

interface SultiHubLandingProps {
  userName?: string;
  targetLanguage: MajorAiLanguage;
  onSelectLanguage?: (lang: MajorAiLanguage) => void;
  onNavigateToChat: () => void;
  onNavigateToVoice: () => void;
  onNavigateToTranslation: () => void;
  onNavigateToTextTranslator?: () => void;
  onNavigateToScanner?: () => void;
  onOpenConversation: (convoId: string) => void;
  onReviewVoiceSession?: (session: AiVoiceSession) => void;
  recentConversations: AiConversation[];
  recentVoiceSessions: AiVoiceSession[];
  onOpenProfile?: () => void;
  /** AI token wallet state + handler for the header strip */
  tokenBalance?: number | null;
  tokenPlan?: string;
  tokenLoading?: boolean;
  onOpenTokenStore?: () => void;
  /** True while conversations and voice sessions are being fetched */
  loadingRecent?: boolean;
}

export const SultiHubLanding: React.FC<SultiHubLandingProps> = ({
  userName = 'Learner',
  targetLanguage,
  onSelectLanguage,
  onNavigateToChat,
  onNavigateToVoice,
  onNavigateToTranslation,
  onNavigateToTextTranslator,
  onNavigateToScanner,
  onOpenConversation,
  onReviewVoiceSession,
  recentConversations,
  recentVoiceSessions,
  tokenBalance,
  tokenPlan,
  tokenLoading,
  onOpenTokenStore,
  loadingRecent = false,
}) => {
  // The strip only surfaces real, live counts — Journey now lives in the
  // language selector, so it is never duplicated here.
  const headerStats = useMemo(
    () => [
      { id: 'chats', emoji: '💬', value: recentConversations.length, label: 'Chats' },
      { id: 'voice', emoji: '🎙️', value: recentVoiceSessions.length, label: 'Voice sessions' },
    ],
    [recentConversations.length, recentVoiceSessions.length]
  );

  const coachCount = AI_COACHES.length;

  return (
    <div className="w-full pb-[calc(var(--nav-height)_+_env(safe-area-inset-bottom)_+_var(--space-6)_+_var(--space-2))]">
      {/* 1. Edge-to-edge hero with a single-row stats strip */}
      <SultiGreetingHeader
        userName={userName}
        tagline="Your multilingual AI communication hub."
        stats={headerStats}
        statsLoading={loadingRecent}
        tokenBalance={tokenBalance}
        tokenPlan={tokenPlan}
        tokenLoading={tokenLoading}
        onOpenTokenStore={onOpenTokenStore}
      />

      <div className="sulti-container space-y-6 pt-5">
        {/* 2. Compact segmented language selector (flag + sliding indicator) */}
        {onSelectLanguage && (
          <LearningLanguageSelector value={targetLanguage} onChange={onSelectLanguage} />
        )}

        {/* 3. Modes — one featured card + balanced 2-column tiles */}
        <section className="space-y-3" aria-labelledby="ai-modes-heading">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="ai-modes-heading" className="text-lg font-extrabold tracking-tight text-ink">
              Choose your mode
            </h2>
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
              {coachCount} AI coaches
            </span>
          </div>

          <FeaturedExperienceCard
            title="Chat Agent"
            description="Practice real conversations with your AI coach."
            actionLabel="Start chatting"
            icon={<MessageSquare className="h-5 w-5" aria-hidden />}
            onClick={onNavigateToChat}
          />

          <div className="grid grid-cols-2 gap-2.5">
            <ExperienceTile
              title="Voice Agent"
              description="Speak aloud and get instant feedback."
              actionLabel="Start speaking"
              icon={<Mic className="h-4.5 w-4.5" aria-hidden />}
              accent="cyan"
              onClick={onNavigateToVoice}
            />

            <ExperienceTile
              title="Live Translation"
              description="Real-time translation while you talk."
              actionLabel="Start live"
              icon={<Languages className="h-4.5 w-4.5" aria-hidden />}
              accent="teal"
              onClick={onNavigateToTranslation}
            />
          </div>
        </section>

        {/* 4. Supporting tools — compact, visually quieter than modes */}
        {(onNavigateToTextTranslator || onNavigateToScanner) && (
          <section className="space-y-2" aria-labelledby="quick-tools-heading">
            <h2
              id="quick-tools-heading"
              className="px-1 text-[10px] font-bold uppercase tracking-[0.16em] text-muted"
            >
              Quick tools
            </h2>
            <div className="space-y-2">
              {onNavigateToTextTranslator && (
                <ExperienceRow
                  variant="tool"
                  title="Text Translator"
                  description="Words, phrases, and audio in one place"
                  icon={<BookOpenCheck className="h-4 w-4" aria-hidden />}
                  onClick={onNavigateToTextTranslator}
                />
              )}

              {onNavigateToScanner && (
                <ExperienceRow
                  variant="tool"
                  title="Scan & Translate"
                  description="Point camera at text — on-device OCR, instant translation"
                  icon={<Camera className="h-4 w-4" aria-hidden />}
                  onClick={onNavigateToScanner}
                />
              )}
            </div>
          </section>
        )}

        {/* 4. Resume card + deduplicated recent sessions */}
        <ContinueLearningCard
          recentConversations={recentConversations}
          recentVoiceSessions={recentVoiceSessions}
          onOpenConversation={onOpenConversation}
          onReviewVoiceSession={onReviewVoiceSession}
          onBrowseAll={onNavigateToChat}
          loading={loadingRecent}
        />
      </div>
    </div>
  );
};
