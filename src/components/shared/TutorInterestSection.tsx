import React, { useState } from 'react';
import { X, Send, Check } from 'lucide-react';
import { sounds } from '../../utils/soundEffects';
import { submitFeatureInterest } from '../../services/featureInterest';
import { useLearningLanguage } from '../../hooks/useLearningLanguage';

/**
 * Human-tutor interest section — Coming Soon preview cards plus a working
 * interest/contact-developer flow that notifies the SultiAI developer.
 * Self-contained: renders its own explainer and interest modals.
 */
export const TutorInterestSection: React.FC = () => {
  const [learningLanguage] = useLearningLanguage();
  const [showInterest, setShowInterest] = useState(false);
  const [interestMessage, setInterestMessage] = useState('');
  const [interestStatus, setInterestStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>(
    'idle'
  );

  const handleSubmitInterest = async () => {
    if (interestStatus === 'sending' || interestStatus === 'sent') return;
    setInterestStatus('sending');
    sounds.playTap();
    try {
      await submitFeatureInterest({
        feature: 'tutor_booking',
        dialect: learningLanguage,
        message: interestMessage.trim() || undefined,
      });
      setInterestStatus('sent');
      sounds.playCorrect();
    } catch {
      setInterestStatus('error');
    }
  };

  const closeInterest = () => {
    setShowInterest(false);
    setInterestMessage('');
    setInterestStatus('idle');
  };

  return (
    <div className="space-y-2.5">
      {/* Coming Soon interest card — padded prompt + padded CTA button */}
      <div className="-mx-4 min-[360px]:-mx-5 rounded-none sm:rounded-2xl border-x-0 sm:border-x border-teal-300/80 dark:border-teal-500/40 bg-gradient-to-br from-teal-100/80 via-white to-cyan-100/60 dark:from-teal-950/50 dark:via-[#1B3242] dark:to-cyan-950/30 shadow-md p-4 min-[360px]:px-5 space-y-3">
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 border border-amber-300/60 dark:border-amber-500/30 text-amber-800 dark:text-amber-200 text-[9px] font-mono font-bold uppercase tracking-wide">
            Coming Soon
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wider text-teal-700/80 dark:text-teal-300/80">
            Human Tutors
          </span>
        </div>

        <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
          Interested in booking <strong className="text-ink">real human tutors</strong> for Bisaya
          or other Filipino dialects? Get 1-on-1 live sessions with vetted native speakers for
          conversation, pronunciation coaching, and culture guidance.
        </p>

        {/* Filipino Tutor option — Coming Soon, opens the interest flow */}
        <div className="rounded-xl border border-teal-300/80 dark:border-teal-500/40 bg-white dark:bg-[#16303F] px-3.5 py-2.5 space-y-2 shadow-2xs">
          <div>
            <span className="block text-xs font-display font-bold text-ink">Filipino Tutor</span>
            <span className="block text-[10px] text-muted">Tagalog, Bisaya &amp; PH dialects</span>
          </div>
          <button
            type="button"
            onClick={() => {
              sounds.playTap();
              setShowInterest(true);
            }}
            className="w-full min-h-[34px] rounded-lg bg-teal-700 hover:bg-teal-600 text-on-brand font-display font-bold text-[11px] px-3 py-1.5 cursor-pointer transition-all active:scale-[0.97] shadow-2xs"
          >
            Book Filipino Tutor
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            sounds.playTap();
            setShowInterest(true);
          }}
          className="w-full min-h-[36px] rounded-xl border border-teal-300 dark:border-teal-400/60 bg-teal-100 hover:bg-teal-200/80 dark:bg-teal-500/20 dark:hover:bg-teal-500/30 text-teal-800 dark:text-teal-200 font-display font-bold text-[11px] px-4 py-1.5 flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-[0.98]"
        >
          <span>I'm Interested — Contact Developer</span>
          <span aria-hidden>→</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* INTEREST / CONTACT DEVELOPER MODAL                                         */}
      {/* ========================================================================= */}
      {showInterest && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          onClick={closeInterest}
        >
          <div
            className="w-full max-w-[420px] rounded-3xl bg-surface border border-line shadow-[var(--shadow-3)] p-5 space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display font-black text-base text-ink leading-tight">
                  What is Human Tutor Booking?
                </h3>
                <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 border border-amber-300/60 dark:border-amber-500/30 text-amber-800 dark:text-amber-200 text-[10px] font-bold uppercase tracking-wide">
                  Coming Soon
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  sounds.playTap();
                  closeInterest();
                }}
                aria-label="Close"
                className="p-2 rounded-xl text-muted hover:text-ink hover:bg-teal-50 dark:hover:bg-teal-500/10 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {interestStatus === 'sent' ? (
              <div className="space-y-3">
                <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-700/40 flex items-start gap-2.5">
                  <span className="w-7 h-7 rounded-full bg-emerald-500 text-on-brand flex items-center justify-center shrink-0">
                    <Check className="w-4 h-4" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-emerald-800 dark:text-emerald-200">
                      Interest received!
                    </p>
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-300/80 mt-0.5 leading-relaxed">
                      Salamat! Your interest in human tutor booking has been sent to the SultiAI
                      developer. We'll notify you once the feature launches.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    sounds.playTap();
                    closeInterest();
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-teal-700 hover:bg-teal-600 text-on-brand font-display font-bold text-sm cursor-pointer transition-colors active:scale-[0.98]"
                >
                  Done
                </button>
              </div>
            ) : (
              <>
                <p className="text-[13px] text-stone-800 dark:text-stone-100 leading-relaxed font-medium">
                  Ang <strong>SultiAI Tutor</strong> kay upcoming feature nga maghatag og{' '}
                  <strong>1-on-1 live sessions</strong> uban sa vetted native Bisaya, Filipino, ug
                  kapindi-pulong dialect speakers — para sa conversation practice, pronunciation
                  coaching, ug culture guidance.
                </p>

                <div className="space-y-1.5">
                  <label className="block text-center text-[11px] font-black uppercase tracking-wider text-teal-800 dark:text-teal-300">
                    Anything specific you want from a tutor? (optional)
                  </label>
                  <textarea
                    value={interestMessage}
                    onChange={(e) => setInterestMessage(e.target.value)}
                    rows={3}
                    maxLength={500}
                    placeholder="e.g. I want help with Cebuano pronunciation for job interviews..."
                    className="w-full min-h-[80px] bg-teal-50/70 dark:bg-teal-500/10 border-2 border-teal-300 dark:border-teal-400/60 hover:border-teal-400 dark:hover:border-teal-300/70 focus:border-teal-600 focus:ring-2 focus:ring-teal-500/50 rounded-2xl px-4 py-3 text-[13px] text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 leading-relaxed resize-none transition-colors cursor-text"
                  />
                </div>

                {interestStatus === 'error' && (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                    Could not send right now — please check your connection and try again.
                  </p>
                )}

                <button
                  type="button"
                  onClick={handleSubmitInterest}
                  disabled={interestStatus === 'sending'}
                  className="w-full min-h-[44px] rounded-xl bg-teal-700 hover:bg-teal-600 disabled:opacity-60 text-on-brand font-display font-bold text-sm cursor-pointer transition-colors active:scale-[0.98] flex items-center justify-center gap-1.5"
                >
                  {interestStatus === 'sending' ? (
                    <span>Sending…</span>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>I'm Interested — Notify Me</span>
                    </>
                  )}
                </button>

                <p className="text-[10px] text-muted/80 text-center leading-relaxed">
                  Your interest helps us prioritize this feature. No spam — we only reach out when
                  tutor booking launches.
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
