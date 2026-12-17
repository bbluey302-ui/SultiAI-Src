import React, { useState } from 'react';
import { ArrowLeft, Send, ChevronDown } from 'lucide-react';
import { AiConversation, AiChatMessage } from '../../types/aiHub';
import { SultiMessageRenderer } from './SultiMessageRenderer';
import { LanguageSelectorModal } from './LanguageSelectorModal';
import { ALL_LANGUAGES } from '../../data/languageCatalog';
import { sounds } from '../../utils/soundEffects';
import { resolveCoach } from '../../services/customAgentsService';

interface SultiChatWorkspaceProps {
  conversation: AiConversation;
  messages: AiChatMessage[];
  onBack: () => void;
  onSendMessage: (text: string, opts?: { alreadySaved?: boolean }) => Promise<void>;
  onRename: (newTitle: string) => void;
  onUpdateTargetLanguage: (lang: string) => void;
  onArchive: (archive: boolean) => void;
  onDelete: () => void;
}

export const SultiChatWorkspace: React.FC<SultiChatWorkspaceProps> = ({
  conversation,
  messages,
  onBack,
  onSendMessage,
  onUpdateTargetLanguage,
}) => {
  const [inputValue, setInputValue] = useState('');
  const [sending, setSending] = useState(false);
  const [langPickerOpen, setLangPickerOpen] = useState(false);

  const coach = resolveCoach(conversation.agentId);
  const targetLanguage = conversation.targetLanguage || 'cebuano';
  const targetLabel = ALL_LANGUAGES.find((l) => l.id === targetLanguage)?.name || targetLanguage;

  const handleSend = async () => {
    const text = inputValue.trim();
    if (!text || sending) return;
    setInputValue('');
    setSending(true);
    try {
      await onSendMessage(text, { alreadySaved: false });
    } finally {
      setSending(false);
    }
  };

  return (
    // Bounded dynamic-viewport column: fills the space between the sticky top
    // app bar (~4rem + top safe-area) and the fixed bottom nav
    // (--nav-height + bottom safe-area). 100dvh tracks mobile browser
    // chrome/keyboard resizes; overflow-hidden + min-h-0 keep the composer
    // anchored instead of letting the page push it off-screen.
    <div className="flex h-[calc(100dvh-var(--nav-height)-var(--keyboard-height,0px)-max(6px,env(safe-area-inset-bottom))-env(safe-area-inset-top)-4rem)] flex-col overflow-hidden select-none">
      {/* Header: coach + language context */}
      <div className="z-10 shrink-0 border-b border-line bg-surface/95 px-1 pb-2.5 pt-1 backdrop-blur">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              sounds.playTap();
              onBack();
            }}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-elevated text-ink transition-all hover:border-brand/40 active:scale-95"
            aria-label="Back to Chat Hub"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-ink">{coach.name}</p>
            <p className="truncate text-[10.5px] text-muted">
              {conversation.scenarioTitle || conversation.title || 'General practice'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              sounds.playTap();
              setLangPickerOpen(true);
            }}
            className="flex min-h-[30px] shrink-0 items-center gap-1 rounded-full border border-brand/25 bg-brand-soft px-2.5 text-[10px] font-mono font-black uppercase tracking-wider text-brand transition-colors hover:border-brand/50"
            aria-label={`Target language: ${targetLabel}. Tap to change.`}
          >
            <span className="max-w-[7.5rem] truncate">{targetLabel}</span>
            <ChevronDown className="h-3 w-3" />
          </button>
        </div>
      </div>

      <LanguageSelectorModal
        open={langPickerOpen}
        title="Target practice language"
        selectedId={targetLanguage}
        scope="philippine"
        selectionMode="target"
        onSelect={(lang) => onUpdateTargetLanguage(lang.id)}
        onClose={() => setLangPickerOpen(false)}
      />

      {/* Messages — the only scrollable region inside the workspace */}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-1 py-3">
        {messages.length === 0 && (
          <div className="rounded-2xl border border-line bg-elevated p-6 text-center">
            <p className="text-sm font-bold text-ink">Start the conversation</p>
            <p className="mt-1 text-xs text-muted">
              Ask in English or try a {targetLabel} phrase — SULTI explains in English and replies
              in {targetLabel}.
            </p>
          </div>
        )}

        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`rounded-2xl border p-3 ${
                isUser ? 'border-brand/25 bg-brand-soft/60' : 'border-line bg-elevated'
              }`}
            >
              <div className="mb-1.5 flex items-center justify-between gap-2 text-[10.5px] text-muted">
                <span className="font-bold text-ink">{isUser ? 'You' : coach.name}</span>
                <span>
                  {new Date(msg.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>

              <SultiMessageRenderer
                content={msg.content}
                translation={msg.translation}
                phoneticGuide={msg.phoneticGuide}
                role={msg.role}
                targetLanguage={targetLanguage}
                vocabularyBreakdown={msg.vocabularyBreakdown}
                corrections={msg.corrections}
                suggestedFollowUps={msg.suggestedFollowUps}
                culturalTip={msg.culturalTip}
                groundingSources={msg.groundingSources}
                mapsLinks={msg.mapsLinks}
                codeBlock={msg.codeBlock}
                tableData={msg.tableData}
                onSelectSuggestion={(text) => {
                  setInputValue(text);
                  void handleSendWith(text);
                }}
              />
            </div>
          );
        })}
      </div>

      {/* Composer — shrink-0 keeps it pinned directly above the bottom nav */}
      <div className="shrink-0 border-t border-line bg-surface/95 px-1 py-2 backdrop-blur">
        <div className="flex items-end gap-2 rounded-2xl border border-line bg-elevated p-1.5">
          <textarea
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            rows={1}
            placeholder={`Message ${coach.name}...`}
            className="max-h-28 min-h-[34px] flex-1 resize-none bg-transparent px-2 py-1.5 text-[13px] text-ink outline-none placeholder:text-muted"
          />
          <button
            type="button"
            onClick={() => void handleSend()}
            disabled={!inputValue.trim() || sending}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand text-on-brand transition-all active:scale-90 disabled:opacity-50"
            aria-label="Send message"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  async function handleSendWith(text: string) {
    if (!text.trim() || sending) return;
    setInputValue('');
    setSending(true);
    try {
      await onSendMessage(text.trim(), { alreadySaved: false });
    } finally {
      setSending(false);
    }
  }
};
