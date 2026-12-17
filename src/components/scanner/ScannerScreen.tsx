import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Camera,
  ChevronDown,
  Copy,
  Loader2,
  RefreshCw,
  ScanLine,
  SwitchCamera,
  Trash2,
  Volume2,
} from 'lucide-react';
import { createWorker, type Worker } from 'tesseract.js';
import { translateLearnerText, type TranslationResult } from '../../services/learnerContentService';
import { speakBisaya, stopBisayaPlayback } from '../../utils/audio';
import { sounds } from '../../utils/soundEffects';
import { getLanguageById, type LanguageCatalogEntry } from '../../data/languageCatalog';
import { LanguageSelectorModal } from '../sulti/LanguageSelectorModal';

type Phase = 'camera' | 'result';

type AgentId = 'jen' | 'mika';

function agentForLanguage(langId: string): AgentId {
  return langId.trim().toLowerCase() === 'filipino' ? 'mika' : 'jen';
}

/**
 * Camera Text Scanner & Multilingual Translator.
 *
 * OCR runs fully on-device via Tesseract.js (no image ever leaves the browser).
 * Translation reuses the existing /api/single/translate endpoint (Groq backend)
 * and spoken playback reuses the existing ElevenLabs TTS path in utils/audio.
 */
export const ScannerScreen: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [phase, setPhase] = useState<Phase>('camera');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [ocrStatus, setOcrStatus] = useState('');
  const [scannedText, setScannedText] = useState('');
  const [sourceLanguage, setSourceLanguage] = useState<string>('auto');
  const [targetLanguage, setTargetLanguage] = useState<string>('cebuano');
  const [selectorTarget, setSelectorTarget] = useState<'source' | 'target' | null>(null);
  const [translating, setTranslating] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [translation, setTranslation] = useState<TranslationResult<string> | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user' = facingMode) => {
      setCameraError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Kamera dili supported niining browser. Gamita ang file upload 대신.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: mode } },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
          setCameraReady(true);
        }
      } catch (err) {
        const name = (err as DOMException)?.name;
        setCameraError(
          name === 'NotAllowedError'
            ? 'Kamera permission denied. Palihog i-allow ang camera access para mag-scan.'
            : 'Walay camera nga ma-access. Pwede nimong i-upload ang litrato 대신.'
        );
      }
    },
    [facingMode]
  );

  const switchCamera = useCallback(() => {
    sounds.playTap();
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    stopCamera();
    void startCamera(next);
  }, [facingMode, startCamera, stopCamera]);

  useEffect(() => {
    void startCamera();
    return () => {
      stopCamera();
      stopBisayaPlayback();
      workerRef.current?.terminate().catch(() => undefined);
      workerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ensureWorker = useCallback(async (): Promise<Worker> => {
    if (workerRef.current) return workerRef.current;
    setOcrStatus('Loading OCR engine…');
    // All Tesseract assets are self-hosted under /public/tesseract so OCR works
    // without any CDN dependency (worker script, WASM core, traineddata).
    const worker = await createWorker(['eng', 'fil'], 1, {
      workerPath: '/tesseract/worker.min.js',
      corePath: '/tesseract/core',
      langPath: '/tesseract/lang',
      logger: (message) => {
        if (message.status === 'recognizing text') {
          setOcrStatus(`Reading text… ${Math.round(message.progress * 100)}%`);
        } else if (message.status) {
          setOcrStatus(message.status);
        }
      },
    });
    workerRef.current = worker;
    return worker;
  }, []);

  const captureFrame = useCallback((): HTMLCanvasElement | null => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return null;
    const scale = Math.min(1, 1600 / video.videoWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas;
  }, []);

  const runOcr = useCallback(
    async (image: HTMLCanvasElement | string) => {
      setScanning(true);
      setErrorMessage(null);
      setInfoMessage(null);
      try {
        const worker = await ensureWorker();
        const { data } = await worker.recognize(image);
        const text = (data.text || '').trim();
        if (!text) {
          setErrorMessage(
            'Walay na-detect nga text. Pangusba ang Camera o picture unya i-try balik.'
          );
        } else {
          setScannedText(text);
          setTranslation(null);
          setPhase('result');
        }
      } catch (err) {
        console.error('OCR failed:', err);
        const detail = err instanceof Error ? err.message : String(err);
        setErrorMessage(
          `OCR failed: ${detail || 'unknown error'}. Sulayi balik — kung magpadayon, i-refresh ang page.`
        );
      } finally {
        setScanning(false);
        setOcrStatus('');
      }
    },
    [ensureWorker]
  );

  const handleCapture = useCallback(() => {
    sounds.playTap();
    const canvas = captureFrame();
    if (!canvas) {
      setErrorMessage('Camera wala pa ready. Huwata lang dayon i-try balik.');
      return;
    }
    void runOcr(canvas);
  }, [captureFrame, runOcr]);

  const handleFileUpload = useCallback(
    async (file: File) => {
      sounds.playTap();
      const url = URL.createObjectURL(file);
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');
        ctx.drawImage(img, 0, 0);
        await runOcr(canvas);
      } catch {
        setErrorMessage('Dili ma-load ang image. Gamita ang laing file.');
      } finally {
        URL.revokeObjectURL(url);
      }
    },
    [runOcr]
  );

  const handleTranslate = useCallback(async () => {
    const text = scannedText.trim();
    if (!text) {
      setErrorMessage('Wala pay na-detect nga text. I-scan balik o mag-type og text.');
      return;
    }
    sounds.playTap();
    setTranslating(true);
    setErrorMessage(null);
    setInfoMessage(null);
    try {
      const result = await translateLearnerText({
        text,
        sourceLanguage,
        targetLanguage,
        includeLearningDetails: true,
      });
      setTranslation(result);
    } catch (err: any) {
      setTranslation(null);
      setErrorMessage(err?.message || 'Translation failed. Try again.');
    } finally {
      setTranslating(false);
    }
  }, [scannedText, sourceLanguage, targetLanguage]);

  const handleListen = useCallback(async () => {
    if (!translation?.translation) return;
    sounds.playTap();
    if (speaking) {
      stopBisayaPlayback();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    try {
      await speakBisaya(
        translation.translation,
        0.88,
        targetLanguage,
        agentForLanguage(targetLanguage)
      );
    } finally {
      setSpeaking(false);
    }
  }, [translation, speaking, targetLanguage]);

  const handleCopy = useCallback(async () => {
    const text = translation?.translation || scannedText;
    if (!text) return;
    sounds.playTap();
    try {
      await navigator.clipboard.writeText(text);
      setInfoMessage('Nakopy sa clipboard.');
    } catch {
      setInfoMessage('Copy failed — select the text manually.');
    }
  }, [translation, scannedText]);

  const handleClear = useCallback(() => {
    sounds.playTap();
    stopBisayaPlayback();
    setSpeaking(false);
    setScannedText('');
    setTranslation(null);
    setErrorMessage(null);
    setInfoMessage(null);
  }, []);

  const handleRescan = useCallback(() => {
    sounds.playTap();
    stopBisayaPlayback();
    setSpeaking(false);
    setTranslation(null);
    setErrorMessage(null);
    setInfoMessage(null);
    setScannedText('');
    setPhase('camera');
    void startCamera();
  }, [startCamera]);

  return (
    <div className="flex h-[calc(100dvh-var(--nav-height)-var(--keyboard-height,0px)-max(6px,env(safe-area-inset-bottom))-env(safe-area-inset-top)-4rem)] flex-col overflow-hidden bg-app text-ink">
      {/* Header — matches the chat workspace: icon back + title + subtitle */}
      <div className="z-10 flex shrink-0 items-center gap-2 border-b border-line bg-surface/95 px-1 pb-2.5 pt-1 backdrop-blur">
        <button
          type="button"
          onClick={() => {
            sounds.playTap();
            onClose();
          }}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-elevated text-ink transition-all hover:border-brand/40 active:scale-95"
          aria-label="Back to Sulti hub"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-xs font-black tracking-wide text-ink">
            Scan &amp; Translate
          </h1>
          <p className="truncate text-[10.5px] text-muted">
            On-device OCR · Cebuano · Filipino · English
          </p>
        </div>
      </div>

      {phase === 'camera' ? (
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Camera viewport */}
          <div className="relative min-h-0 flex-1 overflow-hidden bg-black">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full object-cover"
              style={facingMode === 'user' ? { transform: 'scaleX(-1)' } : undefined}
            />
            {cameraError ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-app p-6 text-center">
                <Camera className="h-10 w-10 text-muted" />
                <p className="text-sm font-semibold text-ink">{cameraError}</p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-2xl bg-brand px-4 py-2 text-xs font-black text-on-brand"
                >
                  Upload Photo Instead
                </button>
              </div>
            ) : (
              scanning && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60">
                  <Loader2 className="h-8 w-8 animate-spin text-white" />
                  <p className="text-xs font-bold text-white">{ocrStatus || 'Reading text…'}</p>
                </div>
              )
            )}
          </div>

          {/* Controls */}
          <div className="flex shrink-0 flex-col items-center gap-2.5 px-1 pb-4 pt-3">
            {errorMessage && (
              <p className="w-full rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-center text-xs font-semibold text-rose-600 dark:text-rose-300">
                {errorMessage}
              </p>
            )}
            <div className="flex w-full max-w-sm items-center justify-center gap-6">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-12 w-12 items-center justify-center rounded-full border border-line bg-elevated text-ink transition active:scale-95"
                aria-label="Upload photo"
                title="Upload photo instead"
              >
                <ScanLine className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={handleCapture}
                disabled={scanning || !cameraReady}
                className="flex h-[72px] w-[72px] items-center justify-center rounded-full border-4 border-background bg-brand shadow-lg transition active:scale-95 disabled:opacity-40"
                aria-label="Capture and scan"
              >
                <Camera className="h-7 w-7 text-on-brand" />
              </button>
              <button
                type="button"
                onClick={switchCamera}
                disabled={scanning || !!cameraError}
                className="flex h-12 w-12 items-center justify-center rounded-full border border-line bg-elevated text-ink transition active:scale-95 disabled:opacity-40"
                aria-label={
                  facingMode === 'environment' ? 'Switch to front camera' : 'Switch to back camera'
                }
                title={facingMode === 'environment' ? 'Front camera' : 'Back camera'}
              >
                <SwitchCamera className="h-5 w-5" />
              </button>
            </div>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleFileUpload(file);
              e.target.value = '';
            }}
          />
        </div>
      ) : (
        /* Result phase */
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-1 py-3">
          {/* Scanned text */}
          <section className="rounded-2xl border border-line bg-elevated p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-brand">
                Detected Text
              </span>
              <button
                type="button"
                onClick={handleClear}
                className="text-[11px] font-bold text-muted transition-colors hover:text-ink"
              >
                Clear
              </button>
            </div>
            <textarea
              value={scannedText}
              onChange={(e) => {
                setScannedText(e.target.value);
                setTranslation(null);
              }}
              rows={4}
              placeholder="Detected text appears here — edit if needed"
              className="w-full resize-none rounded-xl border border-line bg-canvas p-3 text-sm font-medium text-ink placeholder:text-muted focus:border-brand focus:outline-none"
            />
          </section>

          {/* Language Selector Bar — identical to the Text Translator */}
          <div className="flex items-center gap-2 rounded-2xl border border-line bg-surface p-2.5 shadow-soft">
            <button
              type="button"
              onClick={() => setSelectorTarget('source')}
              aria-label="Select source language"
              className="flex min-h-[42px] min-w-0 flex-1 cursor-pointer items-center justify-between gap-1.5 rounded-xl border border-line bg-canvas px-3 py-2 text-left text-xs font-semibold text-ink transition-colors hover:border-brand/40 sm:text-sm"
            >
              <span className="truncate">
                {sourceLanguage === 'auto'
                  ? 'Auto-detect'
                  : getLanguageById(sourceLanguage)?.name || sourceLanguage}
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 text-muted" />
            </button>

            <button
              type="button"
              onClick={() => {
                sounds.playTap();
                if (sourceLanguage === 'auto') return;
                setSourceLanguage(targetLanguage);
                setTargetLanguage(sourceLanguage);
                setTranslation(null);
              }}
              disabled={sourceLanguage === 'auto'}
              aria-label="Swap languages"
              title={
                sourceLanguage === 'auto'
                  ? 'Pick a source language first to swap'
                  : 'Swap languages'
              }
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-brand/20 bg-brand-soft text-brand transition-colors hover:bg-brand hover:text-on-brand active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ArrowLeftRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setSelectorTarget('target')}
              aria-label="Select target language"
              className="flex min-h-[42px] min-w-0 flex-1 cursor-pointer items-center justify-between gap-1.5 rounded-xl border border-line bg-canvas px-3 py-2 text-left text-xs font-semibold text-ink transition-colors hover:border-brand/40 sm:text-sm"
            >
              <span className="truncate">
                {getLanguageById(targetLanguage)?.name || targetLanguage}
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 text-muted" />
            </button>
          </div>
          {sourceLanguage !== 'auto' && (
            <button
              type="button"
              onClick={() => {
                sounds.playTap();
                setSourceLanguage('auto');
                setTranslation(null);
              }}
              className="-mt-1 text-[11px] font-bold text-brand hover:text-brand-strong"
            >
              ← Use auto-detect instead
            </button>
          )}

          {/* Translate */}
          <button
            type="button"
            onClick={handleTranslate}
            disabled={translating}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-brand text-sm font-black text-on-brand shadow-lg transition active:scale-[0.98] disabled:opacity-50"
          >
            {translating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Translating…
              </>
            ) : (
              <>
                <ArrowRight className="h-4 w-4" /> Translate
              </>
            )}
          </button>

          {errorMessage && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-center text-xs font-semibold text-rose-600 dark:text-rose-300">
              {errorMessage}
            </p>
          )}
          {infoMessage && (
            <p className="rounded-xl border border-brand/30 bg-brand-soft px-3 py-2 text-center text-xs font-semibold text-brand">
              {infoMessage}
            </p>
          )}

          {/* Translation result */}
          {translation && (
            <section className="rounded-2xl border border-brand/30 bg-brand-soft p-4">
              <p className="mb-1 text-[11px] font-black uppercase tracking-wider text-brand">
                Translation
              </p>
              <p className="text-lg font-bold leading-snug text-ink">{translation.translation}</p>
              {translation.literalMeaning && (
                <p className="mt-2 text-xs italic text-muted">{translation.literalMeaning}</p>
              )}
              {translation.pronunciation && (
                <p className="mt-1 text-xs text-muted">
                  Pronunciation: {translation.pronunciation}
                </p>
              )}
              {translation.notes && (
                <p className="mt-1 text-[11px] text-muted">{translation.notes}</p>
              )}
            </section>
          )}

          {/* Actions */}
          {translation && (
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handleListen}
                className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-line bg-elevated text-xs font-bold text-ink transition active:scale-95"
              >
                {speaking ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
                {speaking ? 'Stop' : 'Listen'}
              </button>
              <button
                type="button"
                onClick={handleCopy}
                className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-line bg-elevated text-xs font-bold text-ink transition active:scale-95"
              >
                <Copy className="h-4 w-4" /> Copy
              </button>
              <button
                type="button"
                onClick={handleRescan}
                className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-line bg-elevated text-xs font-bold text-ink transition active:scale-95"
              >
                <RefreshCw className="h-4 w-4" /> Rescan
              </button>
            </div>
          )}
          {!translation && (
            <button
              type="button"
              onClick={handleRescan}
              className="flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-elevated text-xs font-bold text-ink transition active:scale-95"
            >
              <RefreshCw className="h-4 w-4" /> Rescan
            </button>
          )}
          <button
            type="button"
            onClick={handleClear}
            className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl text-xs font-bold text-muted transition-colors hover:text-ink"
          >
            <Trash2 className="h-4 w-4" /> Clear All
          </button>
        </div>
      )}

      {/* Searchable language selector — same modal as the Text Translator */}
      <LanguageSelectorModal
        open={selectorTarget !== null}
        title={selectorTarget === 'source' ? 'Select Source Language' : 'Select Target Language'}
        selectedId={selectorTarget === 'source' ? sourceLanguage : targetLanguage}
        selectionMode={selectorTarget === 'target' ? 'target' : 'all'}
        onSelect={(lang: LanguageCatalogEntry) => {
          sounds.playTap();
          if (selectorTarget === 'source') {
            setSourceLanguage(lang.id);
          } else {
            setTargetLanguage(lang.id);
          }
          setTranslation(null);
        }}
        onClose={() => setSelectorTarget(null)}
      />
    </div>
  );
};
