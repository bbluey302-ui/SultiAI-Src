import React, { useEffect, useState } from 'react';
import { Bookmark, Loader2, Plus, Trash2, Volume2, X } from 'lucide-react';
import { sounds } from '../../utils/soundEffects';
import { speakBisaya } from '../../utils/audio';
import {
  ContentLanguage,
  SavedPhrase,
  createSavedPhrase,
  deleteSavedPhrase,
  listSavedPhrases,
} from '../../services/learnerContentService';

interface SavedPhrasesModalProps {
  onClose: () => void;
}

const LANGUAGE_LABEL: Record<ContentLanguage, string> = {
  cebuano: 'Bisaya',
  filipino: 'Filipino',
  english: 'English',
};

export const SavedPhrasesModal: React.FC<SavedPhrasesModalProps> = ({ onClose }) => {
  const [phrases, setPhrases] = useState<SavedPhrase[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [phrase, setPhrase] = useState('');
  const [translation, setTranslation] = useState('');
  const [language, setLanguage] = useState<ContentLanguage>('cebuano');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await listSavedPhrases();
        if (!cancelled) setPhrases(data);
      } catch (err: any) {
        if (!cancelled) setError(err?.message || 'Could not load your saved phrases.');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phrase.trim() || isSaving) return;
    sounds.playTap();
    setIsSaving(true);
    setError(null);
    try {
      const saved = await createSavedPhrase({
        phrase: phrase.trim(),
        translation: translation.trim() || undefined,
        language,
        source: 'manual',
      });
      setPhrases((prev) => [saved, ...prev]);
      setPhrase('');
      setTranslation('');
      sounds.playCorrect();
    } catch (err: any) {
      setError(err?.message || 'Could not save that phrase.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    sounds.playTap();
    setError(null);
    try {
      await deleteSavedPhrase(id);
      setPhrases((prev) => prev.filter((item) => item.id !== id));
    } catch (err: any) {
      setError(err?.message || 'Could not delete that phrase.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div
        className="w-full max-w-md bg-gradient-to-br from-teal-50/90 via-white to-cyan-50/60 dark:from-teal-950/30 dark:via-[#1B3242] dark:to-cyan-950/20 rounded-3xl border border-teal-200/70 dark:border-teal-500/20 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        role="dialog"
        aria-labelledby="saved-phrases-title"
      >
        <div className="p-4 border-b border-teal-200/70 dark:border-teal-500/20 flex items-center justify-between bg-teal-50/60 dark:bg-teal-950/40">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/70 text-teal-600 dark:text-teal-400 flex items-center justify-center">
              <Bookmark className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="saved-phrases-title"
                className="font-display font-black text-sm text-stone-900 dark:text-white"
              >
                Saved Phrases
              </h2>
              <p className="text-[10px] text-stone-500 dark:text-stone-400">
                Stored in your account, available on every device
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              sounds.playTap();
              onClose();
            }}
            className="w-8 h-8 rounded-full bg-teal-50 dark:bg-teal-950/60 text-stone-500 hover:text-stone-900 dark:hover:text-on-brand flex items-center justify-center"
            aria-label="Close saved phrases"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto">
          <form
            onSubmit={handleSave}
            className="space-y-2 p-3 rounded-2xl bg-teal-50/70 dark:bg-teal-950/60 border border-teal-200/70 dark:border-teal-500/20"
          >
            <div className="text-[11px] font-bold text-stone-700 dark:text-stone-300">
              Add a phrase
            </div>
            <input
              value={phrase}
              onChange={(e) => setPhrase(e.target.value)}
              placeholder="e.g. Tagpila ang mangga?"
              maxLength={500}
              className="w-full bg-white dark:bg-teal-950/60 text-stone-900 dark:text-white placeholder:text-stone-400 text-xs px-3 py-2.5 rounded-xl border border-teal-200/70 dark:border-teal-500/20 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <input
                value={translation}
                onChange={(e) => setTranslation(e.target.value)}
                placeholder="English meaning (optional)"
                maxLength={500}
                className="w-full bg-white dark:bg-teal-950/60 text-stone-900 dark:text-white placeholder:text-stone-400 text-xs px-3 py-2.5 rounded-xl border border-teal-200/70 dark:border-teal-500/20 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as ContentLanguage)}
                className="bg-white dark:bg-teal-950/60 text-stone-900 dark:text-white text-xs px-2 py-2.5 rounded-xl border border-teal-200/70 dark:border-teal-500/20 font-bold"
              >
                <option value="cebuano">Bisaya</option>
                <option value="filipino">Filipino</option>
                <option value="english">English</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={isSaving || !phrase.trim()}
              className="w-full min-h-[42px] rounded-xl bg-teal-600 hover:bg-teal-500 text-on-brand text-xs font-black flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              Save phrase
            </button>
          </form>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/50 text-[11px] text-rose-700 dark:text-rose-300 font-semibold">
              {error}
            </div>
          )}

          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-stone-500">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading saved phrases…
            </div>
          ) : phrases.length === 0 ? (
            <p className="py-8 text-center text-xs text-stone-500 dark:text-stone-400">
              No saved phrases yet. Add one above or save a translation.
            </p>
          ) : (
            <div className="space-y-2">
              {phrases.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-2xl border border-teal-200/70 dark:border-teal-500/20 bg-white dark:bg-teal-950/40 space-y-1"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-stone-900 dark:text-white break-words">
                        {item.phrase}
                      </div>
                      {item.translation && (
                        <div className="text-[11px] text-stone-500 dark:text-stone-400 italic break-words">
                          {item.translation}
                        </div>
                      )}
                      <div className="text-[10px] text-teal-700 dark:text-teal-400 font-bold mt-1">
                        {LANGUAGE_LABEL[item.language]} · {item.source || 'manual'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => void speakBisaya(item.phrase, 0.85, item.language)}
                        className="p-2 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300"
                        title="Listen"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => void handleDelete(item.id)}
                        className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
