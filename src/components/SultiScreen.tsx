import React, { lazy, Suspense, useCallback, useState, useEffect } from 'react';
import { ArrowLeft } from 'lucide-react';
import { TargetDialect } from '../types';
import {
  AiConversation,
  AiChatMessage,
  AiVoiceSession,
  MajorAiLanguage,
  AiCoachId,
} from '../types/aiHub';
import {
  fetchUserConversations,
  createConversation,
  updateConversationTitle,
  updateConversationTargetLanguage,
  archiveConversation,
  deleteConversation,
  fetchConversationMessages,
  saveChatMessage,
  recordVoiceSession,
  fetchUserVoiceSessions,
} from '../services/aiHubService';
import { SultiHubLanding } from './sulti/SultiHubLanding';
import { SultiChatAgentHub } from './sulti/SultiChatAgentHub';
import { SultiChatWorkspace } from './sulti/SultiChatWorkspace';
import { SultiVoiceAgentHub } from './sulti/SultiVoiceAgentHub';
import { SultiVoiceSessionModal } from './sulti/SultiVoiceSessionModal';
import { LiveTranslationPanel } from './liveTranslation/LiveTranslationPanel';
import { TextTranslatorPanel } from './sulti/TextTranslatorPanel';

// Kept lazy so the Tesseract.js OCR bundle only loads when the scanner opens.
const ScannerScreen = lazy(() =>
  import('./scanner/ScannerScreen').then((m) => ({ default: m.ScannerScreen }))
);
// Leaflet + province GeoJSON are heavy — load only when the map opens.
const DialectMapScreen = lazy(() =>
  import('./sulti/DialectMapScreen').then((m) => ({ default: m.DialectMapScreen }))
);
import { SultiCreationStudio } from './SultiCreationStudio';
import { TokenStoreModal } from './sulti/TokenStoreModal';
import { TokenWalletSummary, fetchWalletSummary } from '../services/tokenService';
import type {
  LiveSourceLanguage,
  LiveTranslationLanguage,
} from '../services/liveTranslationService';
import { resolveCoach } from '../services/customAgentsService';
import { sounds } from '../utils/soundEffects';
import { useLearningLanguage } from '../hooks/useLearningLanguage';
import { reportDialectDetection } from '../services/dialectMapService';
import { dialectLabel, normalizeDialectId } from '../data/dialectMapData';

interface SultiScreenProps {
  /** Real Supabase user id — all AI hub data is scoped to this account */
  userId?: string;
  /** Supabase JWT used to authenticate backend AI calls */
  authToken?: string;
  /** Signed-in learner's display name (for the greeting header) */
  userName?: string;
  targetDialect: TargetDialect;
  onActivityPerformed?: () => void;
  initialPrompt?: string;
  initialVoiceMode?: boolean;
  initialViewMode?: SultiViewMode;
  hubResetNonce?: number;
  /** True when the dialect map was opened from the Home screen card. */
  dialectMapFromHome?: boolean;
  /** Called when the map's Back button should return to the Home tab. */
  onExitToHome?: () => void;
}

export type SultiViewMode =
  | 'hub'
  | 'chat_hub'
  | 'chat_workspace'
  | 'voice_hub'
  | 'live_translation'
  | 'text_translator'
  | 'scanner'
  | 'dialect_map'
  | 'studio';

export const SultiScreen: React.FC<SultiScreenProps> = ({
  userId,
  authToken,
  userName,
  targetDialect,
  onActivityPerformed,
  initialPrompt,
  initialVoiceMode = false,
  initialViewMode,
  hubResetNonce = 0,
  dialectMapFromHome = false,
  onExitToHome,
}) => {
  const [viewMode, setViewMode] = useState<SultiViewMode>(
    initialViewMode ?? (initialVoiceMode ? 'voice_hub' : 'hub')
  );

  useEffect(() => {
    if (initialViewMode) {
      setViewMode(initialViewMode);
    }
  }, [initialViewMode]);

  useEffect(() => {
    if (hubResetNonce > 0) {
      setViewMode('hub');
    }
  }, [hubResetNonce]);

  // Remember whether the map was entered via the Home card so Back can
  // return there; internal hub navigation keeps the hub as the exit target.
  const [mapExitToHome, setMapExitToHome] = useState(false);
  useEffect(() => {
    if (initialViewMode === 'dialect_map') {
      setMapExitToHome(dialectMapFromHome);
    } else if (initialViewMode) {
      setMapExitToHome(false);
    }
  }, [initialViewMode, dialectMapFromHome]);
  const [targetLanguage, setTargetLanguage] = useLearningLanguage();

  // Conversations and Messages State
  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [currentMessages, setCurrentMessages] = useState<AiChatMessage[]>([]);

  // Voice Sessions State
  const [voiceSessions, setVoiceSessions] = useState<AiVoiceSession[]>([]);
  // Hub activity is fetched once; stats and recent sessions show skeletons until then.
  const [hubLoading, setHubLoading] = useState(Boolean(userId));
  const [activeVoiceSessionConfig, setActiveVoiceSessionConfig] = useState<{
    coachId: AiCoachId;
    /** Catalog language id — majors or any TTS-capable catalog language. */
    targetLanguage: string;
    scenarioTitle: string;
    difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  } | null>(null);

  // AI token wallet
  const [walletSummary, setWalletSummary] = useState<TokenWalletSummary | null>(null);
  const [walletLoading, setWalletLoading] = useState(true);
  const [tokenStoreOpen, setTokenStoreOpen] = useState(false);

  // Live Translation keeps the learner's selected direction when they return
  // to the hub and reopen the translator.
  const [translationPair, setTranslationPair] = useState<{
    source: LiveSourceLanguage;
    target: LiveTranslationLanguage;
  }>({ source: 'english', target: 'cebuano' });
  const handleTranslationPairChange = useCallback(
    (pair: { source: LiveSourceLanguage; target: LiveTranslationLanguage }) =>
      setTranslationPair(pair),
    []
  );

  const refreshWallet = async () => {
    if (!userId) {
      setWalletSummary(null);
      setWalletLoading(false);
      return;
    }
    try {
      const summary = await fetchWalletSummary();
      setWalletSummary(summary);
    } catch {
      // Keep the last known balance; the store sheet surfaces auth errors.
    } finally {
      setWalletLoading(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    setWalletLoading(true);
    if (!userId) {
      setWalletSummary(null);
      setWalletLoading(false);
      return;
    }
    fetchWalletSummary()
      .then((summary) => {
        if (mounted) setWalletSummary(summary);
      })
      .catch(() => {
        // Wallet is optional decoration in the header.
      })
      .finally(() => {
        if (mounted) setWalletLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [userId, authToken]);

  // Load conversations and previous voice sessions on mount
  useEffect(() => {
    if (!userId) {
      setConversations([]);
      setVoiceSessions([]);
      setHubLoading(false);
      return;
    }
    let mounted = true;
    setHubLoading(true);
    const loadData = async () => {
      try {
        const [convos, vSessions] = await Promise.all([
          fetchUserConversations(userId),
          fetchUserVoiceSessions(userId),
        ]);
        if (mounted) {
          setConversations(convos);
          setVoiceSessions(vSessions);
        }
      } catch (err) {
        console.warn('Error loading AI Hub data:', err);
      } finally {
        if (mounted) setHubLoading(false);
      }
    };
    loadData();
    return () => {
      mounted = false;
    };
  }, [userId]);

  // Dialect Map: report the learner's profile dialect once (deduped
  // session-side in the service). Fire-and-forget, never blocks UI.
  useEffect(() => {
    const dialect = normalizeDialectId(targetDialect);
    if (dialect === 'uncertain') return;
    reportDialectDetection({ dialect, confidence: 1, sourceType: 'profile' });
  }, [targetDialect]);

  // Handle prefill prompt if passed from another screen
  useEffect(() => {
    if (initialPrompt && initialPrompt.trim()) {
      handleStartNewConversation({
        title: initialPrompt.slice(0, 35) + '...',
        agentId:
          targetLanguage === 'filipino' ? 'mika' : targetLanguage === 'english' ? 'adam' : 'jen',
        targetLanguage,
        initialPrompt,
      });
    }
  }, [initialPrompt]);

  // When active conversation changes, load its message history
  useEffect(() => {
    if (!activeConversationId) {
      setCurrentMessages([]);
      return;
    }
    let mounted = true;
    fetchConversationMessages(activeConversationId).then((msgs) => {
      if (mounted) {
        setCurrentMessages(msgs);
      }
    });
    return () => {
      mounted = false;
    };
  }, [activeConversationId]);

  // Handler: Start a new conversation workspace
  const handleStartNewConversation = async (params: {
    title: string;
    scenarioId?: string;
    scenarioTitle?: string;
    agentId: AiCoachId;
    /** Catalog language id — majors plus Philippine dialects. */
    targetLanguage: string;
    initialPrompt?: string;
  }) => {
    if (!userId) return;
    const coach = resolveCoach(params.agentId);
    const greetingText = params.initialPrompt || coach.greetingMessage.text;

    const newConvo = await createConversation({
      userId,
      title: params.title,
      scenarioId: params.scenarioId,
      scenarioTitle: params.scenarioTitle,
      agentId: params.agentId,
      targetLanguage: params.targetLanguage,
      initialMessage: {
        role: 'assistant',
        content: greetingText,
        translation: coach.greetingMessage.translation,
        phoneticGuide:
          coach.greetingMessage.language === 'cebuano' ? 'Mah-ah-YONG ad-LAW!' : undefined,
        suggestedFollowUps: coach.practiceExamples.slice(0, 3),
      },
    });

    setConversations((prev) => [newConvo, ...prev]);
    setActiveConversationId(newConvo.id);
    setViewMode('chat_workspace');
    onActivityPerformed?.();
  };

  // Handler: Open an existing conversation workspace
  const handleOpenConversation = (convoId: string) => {
    setActiveConversationId(convoId);
    setViewMode('chat_workspace');
  };

  // Dialect Map → start a practice conversation in the region's dialect.
  // Preserve the selected dialect as the conversation's target language
  // (mapping to the language catalog id where names differ).
  const handlePracticeDialect = (dialectId: string) => {
    const catalogId =
      dialectId === 'tagalog' ? 'filipino' : dialectId === 'bicolano' ? 'bikol' : dialectId;
    void handleStartNewConversation({
      title: `${dialectLabel(dialectId)} practice`,
      agentId: 'jen',
      targetLanguage: catalogId || 'cebuano',
    });
  };

  // Handler: Send a message inside the active conversation workspace
  const handleSendMessageInWorkspace = async (text: string, opts?: { alreadySaved?: boolean }) => {
    if (!activeConversationId || !userId) return;

    const activeConvo = conversations.find((c) => c.id === activeConversationId);
    const agentId = activeConvo?.agentId || 'jen';
    const lang = activeConvo?.targetLanguage || targetLanguage;
    const activeCoach = resolveCoach(agentId);

    // 1. Optimistically save and render the user message (skipped on retry so
    //    the user's turn is never duplicated in history).
    if (!opts?.alreadySaved) {
      const userMsg = await saveChatMessage({
        conversationId: activeConversationId,
        userId,
        role: 'user',
        content: text,
      });
      setCurrentMessages((prev) => [...prev, userMsg]);
    }

    // 2. Query backend /api/sulti/chat
    const response = await fetch('/api/sulti/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({
        message: text,
        userId,
        history: currentMessages.slice(-5).map((m) => ({
          role: m.role === 'user' ? 'user' : 'model',
          text: m.content,
        })),
        scenario: activeConvo?.scenarioTitle || activeConvo?.title || 'General practice',
        agentId,
        targetLanguage: lang,
        targetDialect,
        agentName: activeCoach.isCustom ? activeCoach.name : undefined,
        agentPersona: activeCoach.isCustom ? activeCoach.systemPromptIntro : undefined,
      }),
    });

    if (response.status === 402) {
      // Out of tokens — surface the top-up sheet instead of a dead-end error.
      sounds.playTap();
      setTokenStoreOpen(true);
      void refreshWallet();
      return;
    }

    if (!response.ok) {
      throw new Error('Server returned error response');
    }

    const data = await response.json();

    // Dialect Map: reuse the NLP dialect detection already computed for this
    // turn — coarse region aggregation happens server-side.
    const analysis = data.bertAnalysis;
    if (analysis?.dialect) {
      reportDialectDetection({
        dialect: analysis.dialect,
        confidence: Number(analysis.languageConfidence ?? analysis.confidence ?? 0),
        sourceType: 'chat',
      });
    }

    // 3. Save assistant reply with rich structured content
    const botMsg = await saveChatMessage({
      conversationId: activeConversationId,
      userId,
      role: 'assistant',
      content:
        data.content ||
        data.replyBisaya ||
        data.replyEnglish ||
        'Maayo kaayo! Padayon ta sa pagpraktis.',
      translation: data.replyEnglish,
      phoneticGuide: data.phoneticGuide,
      vocabularyBreakdown: data.breakdown,
      corrections:
        data.corrections ||
        (data.grammarCorrection && data.grammarCorrection !== 'Maayo kaayo! Natural paminawon.'
          ? {
              original: text,
              improved: data.grammarCorrection,
              explanation: 'Grammatical guidance from your coach',
            }
          : undefined),
      suggestedFollowUps: data.suggestedReplies,
      culturalTip: data.culturalTip,
      groundingSources: data.searchSources,
      mapsLinks: data.mapsLinks,
    });

    setCurrentMessages((prev) => [...prev, botMsg]);
    onActivityPerformed?.();
    void refreshWallet();
  };

  // Handler: Rename conversation
  const handleRenameConversation = async (convoId: string, newTitle: string) => {
    await updateConversationTitle(convoId, newTitle);
    setConversations((prev) => prev.map((c) => (c.id === convoId ? { ...c, title: newTitle } : c)));
  };

  // Handler: Change a conversation's target practice language
  const handleUpdateConversationLanguage = async (convoId: string, lang: string) => {
    await updateConversationTargetLanguage(convoId, lang);
    setConversations((prev) =>
      prev.map((c) => (c.id === convoId ? { ...c, targetLanguage: lang } : c))
    );
  };

  // Handler: Archive conversation
  const handleArchiveConversation = async (convoId: string, archive: boolean) => {
    await archiveConversation(convoId, archive);
    setConversations((prev) =>
      prev.map((c) => (c.id === convoId ? { ...c, status: archive ? 'archived' : 'active' } : c))
    );
  };

  // Handler: Delete conversation
  const handleDeleteConversation = async (convoId: string) => {
    await deleteConversation(convoId);
    setConversations((prev) => prev.filter((c) => c.id !== convoId));
    if (activeConversationId === convoId) {
      setActiveConversationId(null);
      setViewMode('chat_hub');
    }
  };

  // Handler: Save voice session from modal
  const handleSaveVoiceSession = async (sessionData: Omit<AiVoiceSession, 'id'>) => {
    const recorded = await recordVoiceSession(sessionData);
    setVoiceSessions((prev) => [recorded, ...prev]);
    onActivityPerformed?.();
  };

  const activeConvo = conversations.find((c) => c.id === activeConversationId);

  const isWorkspace = viewMode === 'chat_workspace';

  const contentShell =
    'sulti-container pb-[calc(var(--nav-height)_+_env(safe-area-inset-bottom)_+_var(--space-6))]';

  return (
    <div className={isWorkspace ? 'sulti-container pb-0' : 'w-full'}>
      {/* ======================================================================= */}
      {/* VIEW 1: CREATION STUDIO                                                 */}
      {/* ======================================================================= */}
      {viewMode === 'studio' && (
        <div className={contentShell}>
          <SultiCreationStudio
            targetDialect={targetDialect}
            onInsufficientTokens={() => {
              setTokenStoreOpen(true);
              void refreshWallet();
            }}
          />
        </div>
      )}

      {/* ======================================================================= */}
      {/* VIEW 2: SULTI HUB LANDING (Main Landing Page)                           */}
      {/* Full-width so the hero gradient can bleed to the viewport edges.        */}
      {/* ======================================================================= */}
      {viewMode === 'hub' && (
        <SultiHubLanding
          userName={userName}
          targetLanguage={targetLanguage}
          onSelectLanguage={(lang) => setTargetLanguage(lang)}
          onNavigateToChat={() => setViewMode('chat_hub')}
          onNavigateToVoice={() => setViewMode('voice_hub')}
          onNavigateToTranslation={() => setViewMode('live_translation')}
          onNavigateToTextTranslator={() => setViewMode('text_translator')}
          onNavigateToScanner={() => setViewMode('scanner')}
          onNavigateToDialectMap={() => setViewMode('dialect_map')}
          onOpenConversation={handleOpenConversation}
          recentConversations={conversations}
          recentVoiceSessions={voiceSessions}
          loadingRecent={hubLoading}
          tokenBalance={walletSummary ? walletSummary.wallet.balance : undefined}
          tokenPlan={
            walletSummary?.plan && walletSummary.plan.id !== 'free'
              ? walletSummary.plan.name
              : undefined
          }
          tokenLoading={walletLoading}
          onOpenTokenStore={() => {
            sounds.playTap();
            setTokenStoreOpen(true);
          }}
        />
      )}

      {/* ======================================================================= */}
      {/* VIEW 3: DEDICATED CHAT AGENT HUB                                        */}
      {/* ======================================================================= */}
      {viewMode === 'chat_hub' && (
        <div className={contentShell}>
          <SultiChatAgentHub
            conversations={conversations}
            targetLanguage={targetLanguage}
            onBackToHub={() => setViewMode('hub')}
            onOpenConversation={handleOpenConversation}
            onStartNewConversation={handleStartNewConversation}
            onRenameConversation={handleRenameConversation}
            onArchiveConversation={handleArchiveConversation}
            onDeleteConversation={handleDeleteConversation}
          />
        </div>
      )}

      {/* ======================================================================= */}
      {/* VIEW 4: CONVERSATION WORKSPACE                                          */}
      {/* ======================================================================= */}
      {viewMode === 'chat_workspace' && activeConvo && (
        <SultiChatWorkspace
          conversation={activeConvo}
          messages={currentMessages}
          onBack={() => setViewMode('chat_hub')}
          onSendMessage={handleSendMessageInWorkspace}
          onRename={(newTitle) => handleRenameConversation(activeConvo.id, newTitle)}
          onUpdateTargetLanguage={(lang) => handleUpdateConversationLanguage(activeConvo.id, lang)}
          onArchive={(archive) => handleArchiveConversation(activeConvo.id, archive)}
          onDelete={() => handleDeleteConversation(activeConvo.id)}
        />
      )}

      {/* ======================================================================= */}
      {/* VIEW 5: DEDICATED VOICE AGENT HUB                                       */}
      {/* ======================================================================= */}
      {viewMode === 'voice_hub' && (
        <div className={contentShell}>
          <SultiVoiceAgentHub
            currentLanguage={targetLanguage}
            recentSessions={voiceSessions}
            onBackToHub={() => setViewMode('hub')}
            onStartVoiceSession={(config) => {
              setActiveVoiceSessionConfig(config);
            }}
          />
        </div>
      )}

      {/* ======================================================================= */}
      {/* VIEW 6: LIVE TRANSLATION                                               */}
      {/* ======================================================================= */}
      {viewMode === 'live_translation' && (
        <div className={`${contentShell} space-y-2.5`}>
          <button
            type="button"
            onClick={() => setViewMode('hub')}
            className="press -ml-1 inline-flex min-h-9 items-center gap-1.5 rounded-lg px-1 text-xs font-bold text-muted transition-colors hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4 text-brand" aria-hidden />
            Back to Sulti hub
          </button>
          <LiveTranslationPanel
            embedded
            initialSourceLanguage={translationPair.source}
            initialTargetLanguage={translationPair.target}
            onLanguagePairChange={handleTranslationPairChange}
          />
        </div>
      )}

      {/* ======================================================================= */}
      {/* VIEW 7: TEXT TRANSLATOR                                                 */}
      {/* ======================================================================= */}
      {viewMode === 'text_translator' && (
        <div className={`${contentShell} space-y-2.5`}>
          <button
            type="button"
            onClick={() => setViewMode('hub')}
            className="press -ml-1 inline-flex min-h-9 items-center gap-1.5 rounded-lg px-1 text-xs font-bold text-muted transition-colors hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4 text-brand" aria-hidden />
            Back to Sulti hub
          </button>
          <TextTranslatorPanel />
        </div>
      )}

      {/* ======================================================================= */}
      {/* VIEW 8: SCAN & TRANSLATE (camera OCR → translate)                        */}
      {/* ======================================================================= */}
      {viewMode === 'scanner' && (
        <div className="sulti-container pb-0">
          <Suspense fallback={null}>
            <ScannerScreen onClose={() => setViewMode('hub')} />
          </Suspense>
        </div>
      )}

      {/* ======================================================================= */}
      {/* VIEW 9: PHILIPPINE DIALECT MAP                                           */}
      {/* ======================================================================= */}
      {viewMode === 'dialect_map' && (
        <div className="flex h-[calc(100dvh_-_var(--nav-height)_-_env(safe-area-inset-bottom))] flex-col pb-[calc(var(--nav-height)_+_env(safe-area-inset-bottom))]">
          <Suspense fallback={null}>
            <DialectMapScreen
              onBack={
                mapExitToHome && onExitToHome
                  ? () => {
                      setMapExitToHome(false);
                      onExitToHome();
                    }
                  : () => setViewMode('hub')
              }
              onPracticeDialect={handlePracticeDialect}
            />
          </Suspense>
        </div>
      )}

      {/* ======================================================================= */}
      {/* 2-MINUTE VOICE SESSION MODAL                                            */}
      {/* ======================================================================= */}
      {activeVoiceSessionConfig && (
        <SultiVoiceSessionModal
          userId={userId}
          authToken={authToken}
          coachId={activeVoiceSessionConfig.coachId}
          targetLanguage={activeVoiceSessionConfig.targetLanguage}
          scenarioTitle={activeVoiceSessionConfig.scenarioTitle}
          difficulty={activeVoiceSessionConfig.difficulty}
          onClose={() => setActiveVoiceSessionConfig(null)}
          onSaveSession={handleSaveVoiceSession}
          onAwardXp={() => onActivityPerformed?.()}
          onInsufficientTokens={() => {
            setTokenStoreOpen(true);
            void refreshWallet();
          }}
        />
      )}

      {/* ======================================================================= */}
      {/* AI TOKEN STORE (bottom sheet)                                           */}
      {/* ======================================================================= */}
      {tokenStoreOpen && (
        <TokenStoreModal
          onClose={() => setTokenStoreOpen(false)}
          onChanged={() => {
            void refreshWallet();
          }}
        />
      )}
    </div>
  );
};
