import React, { useState } from 'react';
import {
  Plus,
  ArrowLeft,
  MessageSquare,
  ChevronRight,
  BookOpen,
  Trash2,
  Edit2,
  Archive,
  ArchiveRestore,
  Check,
  AlertCircle,
  Settings2,
} from 'lucide-react';
import { AiConversation, ChatScenario, MajorAiLanguage, AiCoachId } from '../../types/aiHub';
import { CHAT_SCENARIOS } from '../../data/chatScenariosData';
import { resolveCoach } from '../../services/customAgentsService';
import { AgentSettingsSheet } from './AgentSettingsSheet';
import { sounds } from '../../utils/soundEffects';

interface SultiChatAgentHubProps {
  conversations: AiConversation[];
  targetLanguage: MajorAiLanguage;
  onBackToHub: () => void;
  onOpenConversation: (convoId: string) => void;
  onStartNewConversation: (params: {
    title: string;
    scenarioId?: string;
    scenarioTitle?: string;
    agentId: AiCoachId;
    targetLanguage: MajorAiLanguage;
    initialPrompt?: string;
  }) => void;
  onRenameConversation: (convoId: string, newTitle: string) => void;
  onArchiveConversation: (convoId: string, archive: boolean) => void;
  onDeleteConversation: (convoId: string) => void;
}

export const SultiChatAgentHub: React.FC<SultiChatAgentHubProps> = ({
  conversations,
  targetLanguage,
  onBackToHub,
  onOpenConversation,
  onStartNewConversation,
  onRenameConversation,
  onArchiveConversation,
  onDeleteConversation,
}) => {
  const [activeTab, setActiveTab] = useState<'scenarios' | 'history'>('scenarios');
  const [historyFilter, setHistoryFilter] = useState<'active' | 'archived'>('active');

  // Modal dialog states
  const [renamingConvo, setRenamingConvo] = useState<{ id: string; currentTitle: string } | null>(
    null
  );
  const [renameInput, setRenameInput] = useState('');
  const [deletingConvoId, setDeletingConvoId] = useState<string | null>(null);

  const [settingsOpen, setSettingsOpen] = useState(false);

  // Filtered conversations
  const filteredConversations = conversations.filter((convo) => convo.status === historyFilter);

  const handleLaunchScenario = (scenario: ChatScenario) => {
    sounds.playTap();
    onStartNewConversation({
      title: scenario.title,
      scenarioId: scenario.id,
      scenarioTitle: scenario.title,
      agentId: scenario.recommendedCoachId,
      targetLanguage,
      initialPrompt: scenario.initialPrompt,
    });
  };

  const handleStartGeneralChat = () => {
    sounds.playTap();
    onStartNewConversation({
      title: `General Chat (${targetLanguage === 'cebuano' ? 'Bisaya' : targetLanguage})`,
      agentId:
        targetLanguage === 'filipino' ? 'mika' : targetLanguage === 'english' ? 'adam' : 'jen',
      targetLanguage,
    });
  };

  const handleConfirmRename = () => {
    if (renamingConvo && renameInput.trim()) {
      sounds.playTap();
      onRenameConversation(renamingConvo.id, renameInput.trim());
      setRenamingConvo(null);
      setRenameInput('');
    }
  };

  const handleConfirmDelete = () => {
    if (deletingConvoId) {
      sounds.playTap();
      onDeleteConversation(deletingConvoId);
      setDeletingConvoId(null);
    }
  };

  return (
    <div className="space-y-4 pb-12 select-none animate-in fade-in duration-200">
      {/* Unified header card: nav controls + title + mode switcher — full-bleed like HUMAN TUTORS */}
      <div className="-mx-4 min-[360px]:-mx-5 rounded-none sm:rounded-2xl border-2 border-x-0 sm:border-x-2 border-teal-300/80 dark:border-teal-500/40 bg-gradient-to-br from-teal-100/80 via-white to-cyan-100/60 dark:from-teal-950/50 dark:via-[#1B3242] dark:to-cyan-950/30 shadow-md p-4 min-[360px]:px-5 space-y-3">
        {/* Top Bar with Back Button */}
        <div className="flex items-center justify-between gap-3">
          <button
            onClick={() => {
              sounds.playTap();
              onBackToHub();
            }}
            className="p-2 rounded-2xl bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-stone-700 dark:text-stone-300 border border-teal-200/70 dark:border-teal-500/20 flex items-center gap-1.5 text-xs font-bold cursor-pointer active:scale-95 transition-all"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Sulti Hub</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                sounds.playTap();
                setSettingsOpen(true);
              }}
              aria-label="Chat settings"
              className="min-h-[34px] min-w-[34px] rounded-2xl bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-stone-600 dark:text-stone-300 border border-teal-200/70 dark:border-teal-500/20 flex items-center justify-center cursor-pointer active:scale-95 transition-all"
            >
              <Settings2 className="w-4 h-4" />
            </button>
            <button
              onClick={handleStartGeneralChat}
              className="px-3 py-1.5 rounded-2xl bg-teal-600 hover:bg-teal-500 text-on-brand font-bold text-xs flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all shadow-md"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Chat</span>
            </button>
          </div>
        </div>

        {/* Screen Title */}
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-black text-stone-900 dark:text-white">
            Sulti AI Chat Agent
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400 font-medium">
            Choose a scenario or continue a persistent conversation with smart feedback.
          </p>
        </div>

        {/* View Switcher: Scenarios vs My Conversations */}
        <div className="flex items-center p-1 rounded-2xl bg-teal-100/80 dark:bg-teal-950/60 border border-teal-200/70 dark:border-teal-500/25">
          <button
            onClick={() => {
              sounds.playTap();
              setActiveTab('scenarios');
            }}
            className={`flex-1 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'scenarios'
                ? 'bg-teal-600 dark:bg-teal-500 text-on-brand shadow-xs'
                : 'text-teal-800/80 dark:text-teal-200/80 hover:text-teal-950 dark:hover:text-teal-100'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Practice a Scenario</span>
          </button>
          <button
            onClick={() => {
              sounds.playTap();
              setActiveTab('history');
            }}
            className={`flex-1 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'history'
                ? 'bg-teal-600 dark:bg-teal-500 text-on-brand shadow-xs'
                : 'text-teal-800/80 dark:text-teal-200/80 hover:text-teal-950 dark:hover:text-teal-100'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>My Conversations ({conversations.length})</span>
          </button>
        </div>
      </div>

      {/* ======================================================================= */}
      {/* TAB 1: PRACTICE A SCENARIO (Categorized by 8 categories)                */}
      {/* ======================================================================= */}
      {activeTab === 'scenarios' && (
        <div className="space-y-4">
          {/* Scenarios Grid */}
          {CHAT_SCENARIOS.length === 0 ? (
            <div className="p-8 text-center rounded-3xl bg-gradient-to-br from-teal-50/90 via-white to-cyan-50/60 dark:from-teal-950/30 dark:via-[#1B3242] dark:to-cyan-950/20 border border-teal-200/70 dark:border-teal-500/20 space-y-2">
              <p className="text-sm font-bold text-stone-900 dark:text-white">No scenarios found</p>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                No scenarios are available right now.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5">
              {CHAT_SCENARIOS.map((scen) => {
                const coach = resolveCoach(scen.recommendedCoachId);
                return (
                  <div
                    key={scen.id}
                    onClick={() => handleLaunchScenario(scen)}
                    className="group p-4 rounded-2xl bg-gradient-to-br from-teal-50/90 via-white to-cyan-50/60 dark:from-teal-950/30 dark:via-[#1B3242] dark:to-cyan-950/20 hover:from-teal-100/80 dark:hover:from-teal-950/50 border-2 border-ink/40 dark:border-white/40 hover:border-teal-600/70 dark:hover:border-teal-400/60 transition-all cursor-pointer shadow-md active:scale-[0.98] space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-lg bg-teal-500/10 text-teal-700 dark:text-teal-300 font-bold uppercase tracking-wider border border-teal-200/60 dark:border-teal-500/25">
                            {scen.categoryLabel}
                          </span>
                          <span
                            className={`text-[10px] font-mono px-1.5 py-0.5 rounded-lg font-bold border ${
                              scen.difficulty === 'Beginner'
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200/60 dark:border-emerald-500/25'
                                : scen.difficulty === 'Intermediate'
                                  ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-200/60 dark:border-amber-500/25'
                                  : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-200/60 dark:border-rose-500/25'
                            }`}
                          >
                            {scen.difficulty}
                          </span>
                        </div>
                        <h3 className="font-display font-black text-sm text-stone-900 dark:text-white group-hover:text-teal-400 transition-colors">
                          {scen.title}
                        </h3>
                      </div>

                      {/* Coach Avatar */}
                      <div className="flex items-center gap-1.5 shrink-0 bg-teal-50 dark:bg-teal-950/70 px-2 py-1 rounded-2xl border border-teal-200/70 dark:border-teal-500/20">
                        <img
                          src={coach.avatar}
                          alt={coach.name}
                          className="w-6 h-6 rounded-full object-cover"
                        />
                        <span className="text-[10px] font-bold text-stone-700 dark:text-stone-300 hidden sm:inline">
                          {coach.name}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-stone-600 dark:text-[#8E9BAE] leading-relaxed">
                      {scen.description}
                    </p>

                    <div className="pt-1 flex items-center justify-between text-xs border-t border-teal-100 dark:border-teal-500/15">
                      <span className="text-[11px] text-stone-500 dark:text-stone-400 truncate max-w-[200px]">
                        🎯 {scen.suggestedGoal}
                      </span>
                      <span className="flex items-center gap-1 whitespace-nowrap rounded-full bg-teal-700 group-hover:bg-teal-600 px-2.5 py-1 text-[10px] font-bold text-on-brand transition-colors">
                        <span>Start Scenario</span>
                        <ChevronRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ======================================================================= */}
      {/* TAB 2: MY CONVERSATIONS (History Management, Rename, Archive, Delete)   */}
      {/* ======================================================================= */}
      {activeTab === 'history' && (
        <div className="rounded-2xl border-2 border-ink/40 dark:border-white/40 bg-gradient-to-br from-teal-50/90 via-white to-cyan-50/60 dark:from-teal-950/30 dark:via-[#1B3242] dark:to-cyan-950/20 shadow-md p-3.5 space-y-3">
          {/* Status Sub-filter — inside the container */}
          <div className="flex items-center justify-center gap-1.5">
            {(['active', 'archived'] as const).map((filter) => (
              <button
                key={filter}
                onClick={() => {
                  sounds.playTap();
                  setHistoryFilter(filter);
                }}
                className={`px-3 py-1 rounded-xl text-xs font-bold capitalize transition-all cursor-pointer ${
                  historyFilter === filter
                    ? 'bg-teal-600 text-on-brand shadow-xs'
                    : 'bg-teal-50 dark:bg-teal-950/60 text-stone-600 dark:text-stone-400 border border-teal-200/70 dark:border-teal-500/20'
                }`}
              >
                {filter}
              </button>
            ))}
          </div>

          {filteredConversations.length === 0 ? (
            <div className="p-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-200/60 dark:border-teal-500/25 flex items-center justify-center mx-auto text-xl">
                💬
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-stone-900 dark:text-white">
                  No {historyFilter} conversations found
                </p>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Start a scenario or general chat above to begin your persistent conversation
                  history.
                </p>
              </div>
              <button
                onClick={handleStartGeneralChat}
                className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-on-brand font-bold text-xs cursor-pointer"
              >
                Start a Conversation
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredConversations.map((convo) => {
                const coach = resolveCoach(convo.agentId);
                const isArchived = convo.status === 'archived';

                return (
                  <div
                    key={convo.id}
                    className="p-3 rounded-2xl bg-white/80 dark:bg-white/5 border border-teal-200/70 dark:border-teal-500/20 hover:border-teal-400 dark:hover:border-teal-400/40 transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
                  >
                    <div
                      onClick={() => {
                        sounds.playTap();
                        onOpenConversation(convo.id);
                      }}
                      className="flex items-center gap-3 min-w-0 cursor-pointer flex-1"
                    >
                      <img
                        src={coach.avatar}
                        alt={coach.name}
                        className="w-10 h-10 rounded-2xl object-cover shrink-0 border border-teal-500/30"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-xs text-stone-900 dark:text-white truncate">
                            {convo.title}
                          </h4>
                          {isArchived && (
                            <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-teal-500/15 text-stone-400">
                              Archived
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate mt-0.5">
                          {convo.lastMessagePreview || `Conversation with ${coach.name}`}
                        </div>
                        <div className="flex items-center gap-2 mt-1 text-[10px] font-mono text-stone-400">
                          <span>{coach.name}</span>
                          <span>•</span>
                          <span className="capitalize">{convo.targetLanguage}</span>
                          <span>•</span>
                          <span>{new Date(convo.updatedAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                    </div>

                    {/* Actions: Resume, Rename, Archive, Delete */}
                    <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                      <button
                        onClick={() => {
                          sounds.playTap();
                          onOpenConversation(convo.id);
                        }}
                        className="px-2.5 py-1 rounded-xl bg-teal-600 hover:bg-teal-500 text-on-brand font-bold text-xs cursor-pointer transition-colors shadow-xs"
                      >
                        Resume
                      </button>

                      <button
                        onClick={() => {
                          sounds.playTap();
                          setRenamingConvo({ id: convo.id, currentTitle: convo.title });
                          setRenameInput(convo.title);
                        }}
                        className="p-1.5 rounded-xl hover:bg-teal-50 dark:hover:bg-teal-500/15 text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-on-brand cursor-pointer"
                        title="Rename conversation"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => {
                          sounds.playTap();
                          onArchiveConversation(convo.id, !isArchived);
                        }}
                        className="p-1.5 rounded-xl hover:bg-teal-50 dark:hover:bg-teal-500/15 text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-on-brand cursor-pointer"
                        title={isArchived ? 'Restore conversation' : 'Archive conversation'}
                      >
                        {isArchived ? (
                          <ArchiveRestore className="w-3.5 h-3.5" />
                        ) : (
                          <Archive className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <button
                        onClick={() => {
                          sounds.playTap();
                          setDeletingConvoId(convo.id);
                        }}
                        className="p-1.5 rounded-xl hover:bg-rose-500/10 text-stone-500 dark:text-stone-400 hover:text-rose-500 cursor-pointer"
                        title="Delete conversation"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ======================================================================= */}
      {/* RENAME CONVERSATION MODAL                                               */}
      {/* ======================================================================= */}
      {renamingConvo && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="w-full max-w-sm rounded-3xl bg-gradient-to-br from-teal-50/90 via-white to-cyan-50/60 dark:from-teal-950/30 dark:via-[#1B3242] dark:to-cyan-950/20 border border-teal-200/70 dark:border-teal-500/20 p-5 space-y-4 shadow-2xl">
            <h3 className="font-display font-black text-sm text-stone-900 dark:text-white">
              Rename Conversation
            </h3>
            <input
              type="text"
              value={renameInput}
              onChange={(e) => setRenameInput(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/70 dark:border-teal-500/20 text-xs text-stone-900 dark:text-white focus:outline-none focus:border-teal-500"
              placeholder="Conversation title..."
              autoFocus
            />
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                onClick={() => setRenamingConvo(null)}
                className="px-3 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-500/15 text-stone-700 dark:text-stone-300 font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmRename}
                className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-on-brand font-bold text-xs cursor-pointer"
              >
                Save Title
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================================= */}
      {/* DELETE CONFIRMATION DIALOG                                              */}
      {/* ======================================================================= */}
      {deletingConvoId && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="w-full max-w-sm rounded-3xl bg-gradient-to-br from-teal-50/90 via-white to-cyan-50/60 dark:from-teal-950/30 dark:via-[#1B3242] dark:to-cyan-950/20 border border-rose-500/30 p-5 space-y-3 shadow-2xl">
            <div className="flex items-center gap-2 text-rose-500 font-bold text-sm">
              <AlertCircle className="w-4 h-4" />
              <span>Delete Conversation?</span>
            </div>
            <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
              Are you sure you want to delete this conversation workspace? This action cannot be
              undone and will permanently remove all message history for this session.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setDeletingConvoId(null)}
                className="px-3 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-500/15 text-stone-700 dark:text-stone-300 font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDelete}
                className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer"
              >
                Delete Session
              </button>
            </div>
          </div>
        </div>
      )}

      {settingsOpen && <AgentSettingsSheet onClose={() => setSettingsOpen(false)} />}
    </div>
  );
};
