import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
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
  X,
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
    <div className="fixed inset-0 z-[70] overflow-y-auto bg-[#0A121D] text-white">
      {/* Header */}
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/10 bg-[#0A121D]/90 px-4 py-3 backdrop-blur-xl">
        <button
          type="button"
          onClick={() => {
            sounds.playTap();
            onClose();
          }}
          className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-stone-300 hover:bg-white/10"
          aria-label="Close scanner"
        >
          <X className="h-5 w-5" />
        </button>
        <div className="text-center">
          <h1 className="font-display text-sm font-black tracking-wide">Scan &amp; Translate</h1>
          <p className="text-[10px] font-medium text-stone-400">
            On-device OCR · Cebuano · Filipino · English
          </p>
        </div>
        <div className="w-10" />
      </div>

      {phase === 'camera' ? (
        <div className="flex min-h-[calc(100vh-65px)] flex-col">
          {/* Camera viewport */}
          <div className="relative flex-1 overflow-hidden bg-black">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full object-cover"
              style={facingMode === 'user' ? { transform: 'scaleX(-1)' } : undefined}
            />
            {cameraError ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#0A121D] p-6 text-center">
                <Camera className="h-10 w-10 text-stone-500" />
                <p className="text-sm font-semibold text-stone-300">{cameraError}</p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-2xl bg-teal-500 px-4 py-2 text-xs font-black text-on-brand"
                >
                  Upload Photo Instead
                </button>
              </div>
            ) : (
              <>
                {/* Viewfinder hint */}
                <div className="pointer-events-none absolute inset-x-6 top-6 rounded-2xl border-2 border-dashed border-teal-300/60" />
                <p className="pointer-events-none absolute inset-x-0 top-8 text-center text-[11px] font-bold text-white/90 drop-shadow">
                  Point at printed or written text
                </p>
                {scanning && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60">
                    <Loader2 className="h-8 w-8 animate-spin text-teal-300" />
                    <p className="text-xs font-bold text-white">{ocrStatus || 'Reading text…'}</p>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Controls */}
          <div className="flex flex-col items-center gap-3 px-4 pb-8 pt-4">
            {errorMessage && (
              <p className="w-full rounded-xl bg-red-500/15 px-3 py-2 text-center text-xs font-semibold text-red-300">
                {errorMessage}
              </p>
            )}
            <div className="flex w-full max-w-sm items-center justify-center gap-6">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition active:scale-95"
                aria-label="Upload photo"
                title="Upload photo instead"
              >
                <ScanLine className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={handleCapture}
                disabled={scanning || !cameraReady}
                className="flex h-[72px] w-[72px] items-center justify-center rounded-full border-4 border-white bg-teal-500 shadow-lg transition active:scale-95 disabled:opacity-40"
                aria-label="Capture and scan"
              >
                <Camera className="h-7 w-7 text-white" />
              </button>
              <button
                type="button"
                onClick={switchCamera}
                disabled={scanning || !!cameraError}
                className="flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition active:scale-95 disabled:opacity-40"
                aria-label={
                  facingMode === 'environment' ? 'Switch to front camera' : 'Switch to back camera'
                }
                title={facingMode === 'environment' ? 'Front camera' : 'Back camera'}
              >
                <SwitchCamera className="h-5 w-5" />
              </button>
            </div>
            <p className="text-center text-[10px] font-medium text-stone-500">
              Photos stay on your device — only the extracted text is translated.
            </p>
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
        <div className="mx-auto flex min-h-[calc(100vh-65px)] w-full max-w-md flex-col gap-3 overflow-y-auto px-4 pb-28 pt-4">
          {/* Scanned text */}
          <section className="rounded-2xl border border-white/10 bg-white/5 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-teal-300">
                Detected Text
              </span>
              <button
                type="button"
                onClick={handleClear}
                className="text-[11px] font-bold text-stone-400 hover:text-white"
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
              className="w-full resize-none rounded-xl border border-white/10 bg-black/30 p-3 text-sm font-medium text-white placeholder:text-stone-500 focus:border-teal-400 focus:outline-none"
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
              className="-mt-1 text-[11px] font-bold text-teal-300 hover:text-teal-200"
            >
              ← Use auto-detect instead
            </button>
          )}

          {/* Translate */}
          <button
            type="button"
            onClick={handleTranslate}
            disabled={translating}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-teal-500 text-sm font-black text-on-brand shadow-lg transition active:scale-[0.98] disabled:opacity-50"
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
            <p className="rounded-xl bg-red-500/15 px-3 py-2 text-center text-xs font-semibold text-red-300">
              {errorMessage}
            </p>
          )}
          {infoMessage && (
            <p className="rounded-xl bg-teal-500/15 px-3 py-2 text-center text-xs font-semibold text-teal-300">
              {infoMessage}
            </p>
          )}

          {/* Translation result */}
          {translation && (
            <section className="rounded-2xl border border-teal-400/30 bg-teal-500/10 p-4">
              <p className="mb-1 text-[11px] font-black uppercase tracking-wider text-teal-300">
                Translation
              </p>
              <p className="text-lg font-bold leading-snug text-white">{translation.translation}</p>
              {translation.literalMeaning && (
                <p className="mt-2 text-xs italic text-stone-400">{translation.literalMeaning}</p>
              )}
              {translation.pronunciation && (
                <p className="mt-1 text-xs text-stone-400">
                  Pronunciation: {translation.pronunciation}
                </p>
              )}
              {translation.notes && (
                <p className="mt-1 text-[11px] text-stone-500">{translation.notes}</p>
              )}
            </section>
          )}

          {/* Actions */}
          {translation && (
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handleListen}
                className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 text-xs font-bold text-white transition active:scale-95"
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
                className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 text-xs font-bold text-white transition active:scale-95"
              >
                <Copy className="h-4 w-4" /> Copy
              </button>
              <button
                type="button"
                onClick={handleRescan}
                className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 text-xs font-bold text-white transition active:scale-95"
              >
                <RefreshCw className="h-4 w-4" /> Rescan
              </button>
            </div>
          )}
          {!translation && (
            <button
              type="button"
              onClick={handleRescan}
              className="flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 text-xs font-bold text-white transition active:scale-95"
            >
              <RefreshCw className="h-4 w-4" /> Rescan
            </button>
          )}
          <button
            type="button"
            onClick={handleClear}
            className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl text-xs font-bold text-stone-400 hover:text-white"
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
