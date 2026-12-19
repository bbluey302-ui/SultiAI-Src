import React, { useMemo } from 'react';
import { BookOpenCheck, Camera, Languages, Map, MessageSquare, Mic } from 'lucide-react';
import { AiConversation, AiVoiceSession, MajorAiLanguage } from '../../types/aiHub';
import { SultiGreetingHeader } from './SultiGreetingHeader';
import { ExperienceRow, FeaturedExperienceCard } from './ExperienceCard';
import { TutorInterestSection } from '../shared/TutorInterestSection';

interface SultiHubLandingProps {
  userName?: string;
  targetLanguage: MajorAiLanguage;
  onSelectLanguage?: (lang: MajorAiLanguage) => void;
  onNavigateToChat: () => void;
  onNavigateToVoice: () => void;
  onNavigateToTranslation: () => void;
  onNavigateToTextTranslator?: () => void;
  onNavigateToScanner?: () => void;
  onNavigateToDialectMap?: () => void;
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
  onNavigateToDialectMap,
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

  return (
    <div className="w-full pb-[calc(var(--nav-height)_+_env(safe-area-inset-bottom))]">
      {/* Edge-to-edge hero with a single-row stats strip (incl. AI token balance) */}
      <SultiGreetingHeader
        userName={userName}
        stats={headerStats}
        statsLoading={loadingRecent}
        tokenBalance={tokenBalance}
        tokenPlan={tokenPlan}
        tokenLoading={tokenLoading}
        onOpenTokenStore={onOpenTokenStore}
      />

      <div className="sulti-container space-y-6 pt-5">
        {/* Modes — uniform compact rows */}
        <section className="space-y-2" aria-label="AI modes">
          <FeaturedExperienceCard
            title="Chat Agent"
            actionLabel="Start chatting"
            icon={<MessageSquare className="h-4 w-4" aria-hidden />}
            onClick={onNavigateToChat}
          />

          <ExperienceRow
            variant="tool"
            accent="teal"
            title="Voice Agent"
            description="Speak aloud and get instant feedback."
            actionLabel="Start speaking"
            icon={<Mic className="h-4 w-4" aria-hidden />}
            onClick={onNavigateToVoice}
          />

          <ExperienceRow
            variant="tool"
            accent="teal"
            title="Live Translation"
            description="Real-time translation while you talk."
            actionLabel="Start live"
            icon={<Languages className="h-4 w-4" aria-hidden />}
            onClick={onNavigateToTranslation}
          />
        </section>

        {/* Supporting tools — same compact row design */}
        {(onNavigateToTextTranslator || onNavigateToScanner || onNavigateToDialectMap) && (
          <section className="space-y-2" aria-label="Quick tools">
            <div className="space-y-2">
              {onNavigateToTextTranslator && (
                <ExperienceRow
                  variant="tool"
                  accent="teal"
                  title="Text Translator"
                  description="Words, phrases, and audio in one place"
                  actionLabel="Open"
                  icon={<BookOpenCheck className="h-4 w-4" aria-hidden />}
                  onClick={onNavigateToTextTranslator}
                />
              )}

              {onNavigateToScanner && (
                <ExperienceRow
                  variant="tool"
                  accent="teal"
                  title="Scan & Translate"
                  description="Point camera at text — on-device OCR, instant translation"
                  actionLabel="Open"
                  icon={<Camera className="h-4 w-4" aria-hidden />}
                  onClick={onNavigateToScanner}
                />
              )}

              {onNavigateToDialectMap && (
                <ExperienceRow
                  variant="tool"
                  accent="teal"
                  title="Dialect Map"
                  description="See which Philippine dialects are spoken where"
                  actionLabel="Open"
                  icon={<Map className="h-4 w-4" aria-hidden />}
                  onClick={onNavigateToDialectMap}
                />
              )}
            </div>
          </section>
        )}

        {/* Human tutor booking — Coming Soon interest section */}
        <section className="space-y-2" aria-label="Learn with humans">
          <TutorInterestSection />
        </section>
      </div>
    </div>
  );
};
