import React, { useMemo } from 'react';
import { BookOpenCheck, Languages, MessageSquare, Mic } from 'lucide-react';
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
    <div className="w-full pb-[calc(var(--nav-height)_+_env(safe-area-inset-bottom)_+_var(--space-6))]">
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

      <div className="sulti-container space-y-5 pt-4">
        {/* 2. Compact segmented language selector (flag + sliding indicator) */}
        {onSelectLanguage && (
          <LearningLanguageSelector value={targetLanguage} onChange={onSelectLanguage} />
        )}

        {/* 3. One featured Chat card + quiet 2-column mode tiles */}
        <section className="space-y-3" aria-labelledby="ai-modes-heading">
          <h2 id="ai-modes-heading" className="text-xl font-extrabold tracking-tight text-ink">
            Choose your mode
          </h2>

          <FeaturedExperienceCard
            title="Chat Agent"
            description="Practice real conversations."
            actionLabel="Start chatting"
            badge={`${coachCount} coaches`}
            icon={<MessageSquare className="h-5 w-5" aria-hidden />}
            onClick={onNavigateToChat}
          />

          <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
            <ExperienceTile
              title="Voice Agent"
              description="Speak & get feedback"
              badge="Live"
              actionLabel="Start speaking"
              icon={<Mic className="h-4 w-4" aria-hidden />}
              accent="cyan"
              onClick={onNavigateToVoice}
            />

            <ExperienceTile
              title="Live Translation"
              description="Translate on the fly"
              badge="3 languages"
              actionLabel="Start live"
              icon={<Languages className="h-4 w-4" aria-hidden />}
              accent="teal"
              onClick={onNavigateToTranslation}
            />
          </div>

          {onNavigateToTextTranslator && (
            <ExperienceRow
              title="Text Translator"
              description="Words, phrases, and audio in one place"
              badge="Learn mode"
              actionLabel="Open translator"
              icon={<BookOpenCheck className="h-4 w-4" aria-hidden />}
              accent="brand"
              onClick={onNavigateToTextTranslator}
            />
          )}
        </section>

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
