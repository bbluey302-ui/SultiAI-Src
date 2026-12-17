import React, { useState } from 'react';
import {
  ArrowRightLeft,
  Bookmark,
  Copy,
  Check,
  Languages,
  Loader2,
  Volume2,
  X,
} from 'lucide-react';
import { sounds } from '../../utils/soundEffects';
import { speakBisaya } from '../../utils/audio';
import {
  ContentLanguage,
  TranslationResult,
  createSavedPhrase,
  translateLearnerText,
} from '../../services/learnerContentService';

interface TranslateModalProps {
  onClose: () => void;
}

type SourceLanguage = ContentLanguage | 'auto';

const TARGETS: { value: ContentLanguage; label: string }[] = [
  { value: 'english', label: 'English' },
  { value: 'cebuano', label: 'Bisaya' },
  { value: 'filipino', label: 'Filipino' },
];

export const TranslateModal: React.FC<TranslateModalProps> = ({ onClose }) => {
  const [text, setText] = useState('');
  const [sourceLanguage, setSourceLanguage] = useState<SourceLanguage>('auto');
  const [targetLanguage, setTargetLanguage] = useState<ContentLanguage>('english');
  const [result, setResult] = useState<TranslationResult | null>(null);
  const [isTranslating, setIsTranslating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleTranslate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || isTranslating) return;
    sounds.playTap();
    setIsTranslating(true);
    setError(null);
    setResult(null);
    setSaved(false);
    try {
      const data = await translateLearnerText({
        text: text.trim(),
        sourceLanguage,
        targetLanguage,
      });
      setResult(data);
      sounds.playCorrect();
    } catch (err: any) {
      setError(err?.message || 'Translation is unavailable right now.');
      sounds.playWrong();
    } finally {
      setIsTranslating(false);
    }
  };

  const handleCopy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.translation);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setError('Could not copy to the clipboard.');
    }
  };

  const handleSave = async () => {
    if (!result || isSaving) return;
    setIsSaving(true);
    setError(null);
    const language =
      result.detectedSourceLanguage ||
      (result.sourceLanguage === 'auto' ? null : result.sourceLanguage);
    if (!language) {
      setError('Could not detect the source language. Choose it manually before saving.');
      setIsSaving(false);
      return;
    }
    try {
      await createSavedPhrase({
        phrase: text.trim(),
        translation: result.translation,
        language,
        source: 'translation',
      });
      setSaved(true);
      sounds.playCorrect();
    } catch (err: any) {
      setError(err?.message || 'Could not save this translation.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div
        className="w-full max-w-md bg-gradient-to-br from-teal-50/90 via-white to-cyan-50/60 dark:from-teal-950/30 dark:via-[#1B3242] dark:to-cyan-950/20 rounded-3xl border border-teal-200/70 dark:border-teal-500/20 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        role="dialog"
        aria-labelledby="translate-title"
      >
        <div className="p-4 border-b border-teal-200/70 dark:border-teal-500/20 flex items-center justify-between bg-teal-50/60 dark:bg-teal-950/40">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-950/70 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <Languages className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="translate-title"
                className="font-display font-black text-sm text-stone-900 dark:text-white"
              >
                Translate
              </h2>
              <p className="text-[10px] text-stone-500 dark:text-stone-400">
                Bisaya, Filipino, and English
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              sounds.playTap();
              onClose();
            }}
            className="w-8 h-8 rounded-full bg-teal-50 dark:bg-teal-950/60 text-stone-500 hover:text-stone-900 dark:hover:text-on-brand flex items-center justify-center"
            aria-label="Close translator"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto">
          <form onSubmit={handleTranslate} className="space-y-2">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              maxLength={2000}
              placeholder="Type a word, phrase, or sentence…"
              className="w-full bg-teal-50/70 dark:bg-teal-950/60 text-stone-900 dark:text-white placeholder:text-stone-400 text-xs p-3 rounded-2xl border border-teal-200/70 dark:border-teal-500/20 focus:outline-none focus:ring-2 focus:ring-sky-500 resize-none"
            />

            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              <select
                value={sourceLanguage}
                onChange={(e) => setSourceLanguage(e.target.value as SourceLanguage)}
                className="bg-teal-50/70 dark:bg-teal-950/60 text-stone-900 dark:text-white text-[11px] p-2.5 rounded-xl border border-teal-200/70 dark:border-teal-500/20 font-bold"
              >
                <option value="auto">Auto-detect</option>
                <option value="cebuano">Bisaya</option>
                <option value="filipino">Filipino</option>
                <option value="english">English</option>
              </select>
              <ArrowRightLeft className="w-4 h-4 text-stone-400" />
              <select
                value={targetLanguage}
                onChange={(e) => setTargetLanguage(e.target.value as ContentLanguage)}
                className="bg-teal-50/70 dark:bg-teal-950/60 text-stone-900 dark:text-white text-[11px] p-2.5 rounded-xl border border-teal-200/70 dark:border-teal-500/20 font-bold"
              >
                {TARGETS.map((target) => (
                  <option key={target.value} value={target.value}>
                    {target.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={isTranslating || !text.trim()}
              className="w-full min-h-[44px] rounded-xl bg-sky-600 hover:bg-sky-500 text-on-brand text-xs font-black flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isTranslating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Languages className="w-4 h-4" />
              )}
              {isTranslating ? 'Translating…' : 'Translate'}
            </button>
          </form>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/50 text-[11px] text-rose-700 dark:text-rose-300 font-semibold">
              {error}
            </div>
          )}

          {result && (
            <div className="p-3.5 rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/50 space-y-2">
              <div className="text-sm font-black text-stone-900 dark:text-white break-words">
                {result.translation}
              </div>
              {result.literalMeaning && result.literalMeaning !== result.translation && (
                <div className="text-[11px] text-stone-600 dark:text-stone-300 italic break-words">
                  Literal: {result.literalMeaning}
                </div>
              )}
              {result.notes && (
                <div className="text-[11px] text-stone-600 dark:text-stone-300 break-words">
                  {result.notes}
                </div>
              )}
              <div className="text-[10px] font-mono text-sky-700 dark:text-sky-300">
                {result.register} · {result.provider}/{result.model} · {result.latencyMs} ms
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  onClick={() => void speakBisaya(result.translation, 0.85, result.targetLanguage)}
                  className="flex-1 min-h-[40px] rounded-xl bg-white dark:bg-teal-950/60 text-sky-700 dark:text-sky-300 text-[11px] font-bold flex items-center justify-center gap-1.5 border border-sky-200 dark:border-sky-800/60"
                >
                  <Volume2 className="w-3.5 h-3.5" /> Listen
                </button>
                <button
                  onClick={() => void handleCopy()}
                  className="flex-1 min-h-[40px] rounded-xl bg-white dark:bg-teal-950/60 text-stone-700 dark:text-stone-200 text-[11px] font-bold flex items-center justify-center gap-1.5 border border-teal-200/70 dark:border-teal-500/20"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button
                  onClick={() => void handleSave()}
                  disabled={isSaving || saved}
                  className="flex-1 min-h-[40px] rounded-xl bg-teal-600 text-on-brand text-[11px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-60"
                >
                  {isSaving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Bookmark className="w-3.5 h-3.5" />
                  )}
                  {saved ? 'Saved' : 'Save'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
