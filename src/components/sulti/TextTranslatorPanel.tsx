import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Check,
  ChevronDown,
  ClipboardPaste,
  Copy,
  Languages,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { TranslationResult, translateLearnerText } from '../../services/learnerContentService';
import {
  getLanguageById,
  isLanguagePairSupported,
  LanguageCatalogEntry,
} from '../../data/languageCatalog';
import { LanguageSelectorModal } from './LanguageSelectorModal';
import { speakBisaya } from '../../utils/audio';
import { sounds } from '../../utils/soundEffects';

const MAX_CHARS = 2000;
const AUTO_TRANSLATE_DEBOUNCE_MS = 750;
const PAIR_STORAGE_KEY = 'sultiai_translator_pair';
const RECENT_STORAGE_KEY = 'sultiai_translator_recent_langs';

function loadSavedPair(): { source: string; target: string } {
  try {
    const raw = localStorage.getItem(PAIR_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { source?: string; target?: string };
      if (
        parsed.source &&
        parsed.target &&
        getLanguageById(parsed.source) &&
        getLanguageById(parsed.target)
      ) {
        return { source: parsed.source, target: parsed.target };
      }
    }
  } catch {
    // ignore
  }
  return { source: 'english', target: 'cebuano' };
}

function loadRecentIds(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((id): id is string => typeof id === 'string' && Boolean(getLanguageById(id)))
          .slice(0, 6);
      }
    }
  } catch {
    // ignore
  }
  return ['english', 'cebuano', 'filipino'];
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export const TextTranslatorPanel: React.FC = () => {
  const initialPair = loadSavedPair();
  const [sourceLanguage, setSourceLanguage] = useState<string>(initialPair.source);
  const [targetLanguage, setTargetLanguage] = useState<string>(initialPair.target);
  const [recentIds, setRecentIds] = useState<string[]>(loadRecentIds);
  const [selectorTarget, setSelectorTarget] = useState<'source' | 'target' | null>(null);

  const [sourceText, setSourceText] = useState('');
  const [result, setResult] = useState<TranslationResult<string> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [autoTranslate, setAutoTranslate] = useState(true);
  const [showLearning, setShowLearning] = useState(true);

  const lastRequestKeyRef = useRef<string>('');
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const speechSupported = Boolean(getSpeechRecognitionCtor());

  const sourceLangEntry = getLanguageById(sourceLanguage);
  const targetLangEntry = getLanguageById(targetLanguage);

  useEffect(() => {
    try {
      localStorage.setItem(
        PAIR_STORAGE_KEY,
        JSON.stringify({ source: sourceLanguage, target: targetLanguage })
      );
    } catch {
      // ignore
    }
  }, [sourceLanguage, targetLanguage]);

  const recordRecentLanguage = (id: string) => {
    setRecentIds((prev) => {
      const next = [id, ...prev.filter((item) => item !== id)].slice(0, 6);
      try {
        localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const runTranslation = useCallback(
    async (textToTranslate: string, src: string, tgt: string, force = false) => {
      const trimmed = textToTranslate.trim();
      if (!trimmed) {
        setResult(null);
        setError(null);
        lastRequestKeyRef.current = '';
        return;
      }

      const compatibility = isLanguagePairSupported(src, tgt);
      if (!compatibility.supported) {
        setResult(null);
        setError(compatibility.reason || 'Selected language pair is not supported.');
        lastRequestKeyRef.current = '';
        return;
      }

      const requestKey = `${src}->${tgt}:${trimmed}`;
      if (!force && requestKey === lastRequestKeyRef.current) {
        return;
      }

      lastRequestKeyRef.current = requestKey;
      setLoading(true);
      setError(null);

      try {
        const data = await translateLearnerText({
          text: trimmed,
          sourceLanguage: src,
          targetLanguage: tgt,
          includeLearningDetails: tgt === 'cebuano',
        });
        setResult(data);
      } catch (err) {
        lastRequestKeyRef.current = '';
        setError(err instanceof Error ? err.message : 'Translation failed. Please try again.');
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // Debounced auto-translation when enabled
  useEffect(() => {
    if (!autoTranslate) return;
    const trimmed = sourceText.trim();
    if (!trimmed) {
      setResult(null);
      setError(null);
      lastRequestKeyRef.current = '';
      return;
    }

    const timer = window.setTimeout(() => {
      void runTranslation(sourceText, sourceLanguage, targetLanguage);
    }, AUTO_TRANSLATE_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [sourceText, sourceLanguage, targetLanguage, autoTranslate, runTranslation]);

  // Cleanup speech recognition on unmount
  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const handleSwapLanguages = () => {
    sounds.playTap();
    const nextSource = targetLanguage;
    const nextTarget = sourceLanguage;
    setSourceLanguage(nextSource);
    setTargetLanguage(nextTarget);
    lastRequestKeyRef.current = '';
    if (result?.translation) {
      setSourceText(result.translation);
      setResult(null);
    }
  };

  const handleSelectLanguage = (lang: LanguageCatalogEntry) => {
    sounds.playTap();
    recordRecentLanguage(lang.id);
    if (selectorTarget === 'source') {
      if (lang.id === targetLanguage) {
        setTargetLanguage(sourceLanguage);
      }
      setSourceLanguage(lang.id);
    } else if (selectorTarget === 'target') {
      if (lang.id === sourceLanguage) {
        setSourceLanguage(targetLanguage);
      }
      setTargetLanguage(lang.id);
    }
    setResult(null);
    lastRequestKeyRef.current = '';
  };

  const handleClear = () => {
    sounds.playTap();
    setSourceText('');
    setResult(null);
    setError(null);
    lastRequestKeyRef.current = '';
  };

  const handlePaste = async () => {
    sounds.playTap();
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setSourceText(text.slice(0, MAX_CHARS));
      }
    } catch {
      setError('Clipboard access was denied. Please paste directly into the text box.');
    }
  };

  const handleCopy = async () => {
    if (!result?.translation) return;
    sounds.playTap();
    try {
      await navigator.clipboard.writeText(result.translation);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Unable to copy text to clipboard.');
    }
  };

  const handleSpeak = async () => {
    if (!result?.translation || speaking || !targetLangEntry?.ttsSupported) return;
    sounds.playTap();
    setSpeaking(true);
    try {
      const ttsLang =
        targetLanguage === 'cebuano' ||
        targetLanguage === 'filipino' ||
        targetLanguage === 'english'
          ? targetLanguage
          : 'english';
      await speakBisaya(result.translation, 0.88, ttsLang);
    } finally {
      setSpeaking(false);
    }
  };

  const handleToggleMic = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || !sourceLangEntry?.sttSupported) return;
    sounds.playTap();

    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }

    const recognition = new Ctor();
    recognition.lang = sourceLangEntry.sttLangCode || 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setSourceText((prev) => {
          const combined = prev.trim() ? `${prev.trim()} ${transcript}` : transcript;
          return combined.slice(0, MAX_CHARS);
        });
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const hasLearningDetails = Boolean(
    targetLanguage === 'cebuano' &&
    result &&
    (result.literalMeaning ||
      result.pronunciation ||
      result.notes ||
      (result.alternatives && result.alternatives.length > 0) ||
      (result.examples && result.examples.length > 0) ||
      (result.vocabulary && result.vocabulary.length > 0))
  );

  return (
    <div className="space-y-4 pb-6">
      {/* Language Selector Bar with preserved Swap Languages button */}
      <div className="bg-surface border border-line rounded-2xl p-2.5 shadow-soft flex items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectorTarget('source')}
          aria-label="Select source language"
          className="flex-1 min-w-0 min-h-[42px] bg-canvas text-ink text-xs sm:text-sm font-semibold rounded-xl px-3 py-2 border border-line hover:border-brand/40 flex items-center justify-between gap-1.5 transition-colors cursor-pointer"
        >
          <span className="truncate">{sourceLangEntry?.name || sourceLanguage}</span>
          <ChevronDown className="w-4 h-4 shrink-0 text-muted" />
        </button>

        <button
          type="button"
          onClick={handleSwapLanguages}
          aria-label="Swap languages"
          className="shrink-0 w-10 h-10 rounded-xl bg-brand-soft text-brand border border-brand/20 flex items-center justify-center hover:bg-brand hover:text-on-brand transition-colors active:scale-95 cursor-pointer"
        >
          <ArrowLeftRight className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setSelectorTarget('target')}
          aria-label="Select target language"
          className="flex-1 min-w-0 min-h-[42px] bg-canvas text-ink text-xs sm:text-sm font-semibold rounded-xl px-3 py-2 border border-line hover:border-brand/40 flex items-center justify-between gap-1.5 transition-colors cursor-pointer"
        >
          <span className="truncate">{targetLangEntry?.name || targetLanguage}</span>
          <ChevronDown className="w-4 h-4 shrink-0 text-muted" />
        </button>
      </div>

      {/* Source & Translated Panels */}
      <div className="grid grid-cols-1 gap-3">
        {/* SOURCE TEXT PANEL */}
        <section
          aria-label="Source text"
          className="bg-surface border border-line rounded-2xl p-4 shadow-soft space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted truncate">
              Source Text · {sourceLangEntry?.name || sourceLanguage}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handlePaste}
                aria-label="Paste text"
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-[11px] font-bold text-muted transition-colors hover:border-brand/40 hover:text-ink cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                Paste
              </button>
              {speechSupported && sourceLangEntry?.sttSupported && (
                <button
                  type="button"
                  onClick={handleToggleMic}
                  aria-label={listening ? 'Stop microphone' : 'Voice input'}
                  className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-bold transition-colors cursor-pointer ${
                    listening
                      ? 'border-rose-500/40 bg-rose-500/10 text-rose-500'
                      : 'border-line bg-surface text-muted hover:border-brand/40 hover:text-ink'
                  }`}
                >
                  {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  {listening ? 'Stop' : 'Mic'}
                </button>
              )}
              {sourceText && (
                <button
                  type="button"
                  onClick={handleClear}
                  aria-label="Clear source text"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface text-muted transition-colors hover:border-brand/40 hover:text-ink cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <textarea
            value={sourceText}
            onChange={(e) => setSourceText(e.target.value.slice(0, MAX_CHARS))}
            placeholder="Enter word, phrase, sentence, or paragraph..."
            rows={4}
            maxLength={MAX_CHARS}
            className="w-full resize-y min-h-[108px] bg-transparent text-ink placeholder:text-muted/60 text-base leading-relaxed focus:outline-none"
          />

          <div className="flex items-center justify-between pt-2 border-t border-line/70 gap-2">
            <div className="flex items-center gap-3">
              <span className="text-[11px] font-medium text-muted">
                {sourceText.length} / {MAX_CHARS}
              </span>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-muted cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoTranslate}
                  onChange={(e) => setAutoTranslate(e.target.checked)}
                  className="rounded border-line accent-brand"
                />
                Auto-translate
              </label>
            </div>

            <button
              type="button"
              disabled={!sourceText.trim() || loading}
              onClick={() => void runTranslation(sourceText, sourceLanguage, targetLanguage, true)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-4 text-xs font-bold transition-all cursor-pointer ${
                !sourceText.trim() || loading
                  ? 'border-line bg-surface text-muted'
                  : 'border-transparent bg-brand text-on-brand shadow-sm hover:opacity-95 active:scale-[0.98]'
              }`}
            >
              {loading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Translating...
                </>
              ) : (
                <>
                  <Languages className="w-3.5 h-3.5" />
                  Translate
                </>
              )}
            </button>
          </div>
        </section>

        {/* TRANSLATED TEXT PANEL */}
        <section
          aria-label="Translated text"
          className="bg-surface border border-line rounded-2xl p-4 shadow-soft space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-brand truncate">
              Translation · {targetLangEntry?.name || targetLanguage}
            </span>

            {result?.translation && !loading && (
              <div className="flex items-center gap-1.5 shrink-0">
                {targetLangEntry?.ttsSupported && (
                  <button
                    type="button"
                    onClick={() => void handleSpeak()}
                    disabled={speaking}
                    aria-label="Listen to translation"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-brand-soft text-brand border border-brand/20 hover:bg-brand hover:text-on-brand transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {speaking ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                    Listen
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  aria-label="Copy translation"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-canvas text-ink border border-line hover:border-brand/40 transition-colors cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {loading ? (
            <div className="py-8 flex flex-col items-center justify-center gap-2 text-muted">
              <Loader2 className="w-5 h-5 animate-spin text-brand" />
              <span className="text-xs font-medium">Translating with SultiAI...</span>
            </div>
          ) : error ? (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-3.5 flex items-center justify-between gap-3">
              <p className="text-xs text-rose-500 font-medium">{error}</p>
              <button
                type="button"
                onClick={() =>
                  void runTranslation(sourceText, sourceLanguage, targetLanguage, true)
                }
                className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500 text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry
              </button>
            </div>
          ) : result?.translation ? (
            <p className="text-lg sm:text-xl font-semibold text-ink leading-relaxed whitespace-pre-wrap break-words">
              {result.translation}
            </p>
          ) : (
            <div className="flex min-h-[120px] flex-col items-center justify-center gap-2 text-center">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-canvas text-muted">
                <Languages className="h-4 w-4" />
              </span>
              <p className="text-xs font-semibold text-muted">Translation will appear here</p>
              <p className="text-[10.5px] text-muted/70">
                Type or speak in the source box to begin.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* BISAYA LEARNING FEATURES (SEPARATE SECTION, ONLY WHEN TARGET IS CEBUANO/BISAYA) */}
      {hasLearningDetails && result && !loading && !error && (
        <section
          aria-label="Bisaya learning insights"
          className="bg-surface border border-line rounded-2xl p-4 shadow-soft space-y-3"
        >
          <button
            type="button"
            onClick={() => setShowLearning((prev) => !prev)}
            className="w-full flex items-center justify-between text-left cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand">
              <Sparkles className="w-4 h-4" />
              Bisaya Learning Breakdown
            </span>
            <span className="text-[11px] font-semibold text-muted">
              {showLearning ? 'Hide' : 'Show'}
            </span>
          </button>

          {showLearning && (
            <div className="space-y-3 pt-1 border-t border-line/70">
              <div className="flex flex-wrap items-center gap-2">
                {result.register && (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-brand-soft text-brand border border-brand/20 capitalize">
                    {result.register}
                  </span>
                )}
                {result.pronunciation && (
                  <span className="text-xs text-ink font-medium">
                    <span className="text-muted">Pronunciation: </span>
                    <span className="font-semibold">{result.pronunciation}</span>
                  </span>
                )}
              </div>

              {result.literalMeaning && (
                <div className="text-xs leading-relaxed">
                  <span className="font-semibold text-muted">Meaning: </span>
                  <span className="text-ink">{result.literalMeaning}</span>
                </div>
              )}

              {result.notes && (
                <div className="text-xs leading-relaxed bg-canvas border border-line rounded-xl p-2.5 text-muted">
                  {result.notes}
                </div>
              )}

              {result.alternatives && result.alternatives.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted">
                    Alternative Expressions
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {result.alternatives.map((alt, idx) => (
                      <span
                        key={`${alt}-${idx}`}
                        className="px-2.5 py-1 rounded-lg bg-canvas border border-line text-xs font-medium text-ink"
                      >
                        {alt}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {result.examples && result.examples.length > 0 && (
                <div className="space-y-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-muted">
                    <BookOpen className="w-3.5 h-3.5" />
                    Example Sentences
                  </span>
                  <div className="space-y-1.5">
                    {result.examples.map((ex, idx) => (
                      <div
                        key={`${ex.phrase}-${idx}`}
                        className="bg-canvas border border-line rounded-xl p-2.5 text-xs"
                      >
                        <p className="font-semibold text-ink">{ex.phrase}</p>
                        <p className="text-muted mt-0.5">{ex.meaning}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {result.vocabulary && result.vocabulary.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted">
                    Vocabulary Breakdown
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {result.vocabulary.map((item, idx) => (
                      <div
                        key={`${item.word}-${idx}`}
                        className="flex items-center justify-between gap-2 bg-canvas border border-line rounded-xl px-3 py-2 text-xs"
                      >
                        <span className="font-bold text-brand">{item.word}</span>
                        <span className="text-muted text-right">{item.meaning}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Searchable Language Selector Modal */}
      <LanguageSelectorModal
        open={selectorTarget !== null}
        title={selectorTarget === 'source' ? 'Select Source Language' : 'Select Target Language'}
        selectedId={selectorTarget === 'source' ? sourceLanguage : targetLanguage}
        recentIds={recentIds}
        selectionMode={selectorTarget === 'target' ? 'target' : 'all'}
        onSelect={handleSelectLanguage}
        onClose={() => setSelectorTarget(null)}
      />
    </div>
  );
};
