import React, { useState, useEffect } from 'react';
import { Volume2, LogIn } from 'lucide-react';
import { TargetDialect } from '../types';
import { sounds } from '../utils/soundEffects';
import { speakBisaya } from '../utils/audio';
import { ASSETS } from '../assets/images';
import { UserAvatar } from './shared/UserAvatar';

interface TopHeaderProps {
  streak: number;
  xp: number;
  gems?: number;
  hearts?: number;
  dialect: TargetDialect;
  onOpenDialectModal: () => void;
  onOpenAuditModal: () => void;
  onRefillHearts?: () => void;
  userName?: string;
  userAvatar?: string;
  showHeroGreeting?: boolean;
  onNavigateAction?: (actionType?: string) => void;
  onOpenLogin?: () => void;
  isLoggedIn?: boolean;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  streak,
  xp,
  gems = 285,
  hearts = 5,
  userName = 'Learner',
  userAvatar,
  showHeroGreeting = true,
  onNavigateAction,
  onOpenLogin,
  isLoggedIn = true,
}) => {
  const [isPlayingGreeting, setIsPlayingGreeting] = useState(false);

  const [activeLang, setActiveLang] = useState<'cebuano' | 'filipino' | 'english'>('cebuano');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('sultiai_selected_language');
      if (saved === 'filipino' || saved === 'english' || saved === 'cebuano') {
        setActiveLang(saved);
      }
    }
  }, []);

  // Time-aware greeting supporting Cebuano, Filipino, and English journeys
  const getGreeting = () => {
    const hour = new Date().getHours();
    const name = userName.split(' ')[0] || 'Learner';

    if (activeLang === 'filipino') {
      if (hour < 12) {
        return {
          text: `Magandang umaga, ${name}! 👋`,
          subtext: 'Ready for your Filipino communication practice today?',
        };
      } else if (hour < 18) {
        return {
          text: `Magandang hapon, ${name}! 👋`,
          subtext: 'Ready for your Filipino communication practice today?',
        };
      } else {
        return {
          text: `Magandang gabi, ${name}! 👋`,
          subtext: 'Ready for your Filipino communication practice today?',
        };
      }
    }

    if (activeLang === 'english') {
      if (hour < 12) {
        return {
          text: `Good morning, ${name}! 👋`,
          subtext: 'Ready for your English communication practice today?',
        };
      } else if (hour < 18) {
        return {
          text: `Good afternoon, ${name}! 👋`,
          subtext: 'Ready for your English communication practice today?',
        };
      } else {
        return {
          text: `Good evening, ${name}! 👋`,
          subtext: 'Ready for your English communication practice today?',
        };
      }
    }

    // Default: Cebuano / Bisaya
    if (hour < 12) {
      return {
        text: `Maayong buntag, ${name} 👋`,
        subtext: 'Ready for your Bisaya communication practice today?',
      };
    } else if (hour < 18) {
      return {
        text: `Maayong hapon, ${name} 👋`,
        subtext: 'Ready for your Bisaya communication practice today?',
      };
    } else {
      return {
        text: `Maayong gabii, ${name} 👋`,
        subtext: 'Ready for your Bisaya communication practice today?',
      };
    }
  };

  const greeting = getGreeting();

  // English time-based greeting shown in the hero band
  const displayName = userName.split(' ')[0] || 'Learner';
  const displayHour = new Date().getHours();
  const displayGreeting = {
    text: `${
      displayHour < 12 ? 'Good morning' : displayHour < 18 ? 'Good afternoon' : 'Good evening'
    }, ${displayName}!`,
  };

  const handlePlayAudio = async () => {
    setIsPlayingGreeting(true);
    sounds.playTap();
    await speakBisaya(greeting.text.replace('👋', ''));
    setIsPlayingGreeting(false);
  };

  return (
    <>
      {/* ROW 1: DEDICATED STICKY TOP APP BAR (Full-width, clean containment, zero overlap) */}
      <header
        data-app-header
        className="sticky top-0 z-40 w-full bg-surface/95 backdrop-blur-md border-b border-line shadow-xs transition-colors pt-[env(safe-area-inset-top)]"
      >
        <div className="sulti-container flex items-center justify-between gap-2 py-2.5">
          {/* SultiAI Logo Brand Anchor */}
          <button
            type="button"
            onClick={() => {
              sounds.playTap();
              onNavigateAction?.('home');
            }}
            aria-label="SultiAI Language Hub — go to Home"
            className="press group flex min-h-11 min-w-0 shrink-0 cursor-pointer select-none items-center gap-2 text-left"
          >
            <div className="relative shrink-0">
              <div className="w-8 h-8 rounded-xl overflow-hidden border border-brand/30 bg-brand-soft shadow-xs flex items-center justify-center group-hover:border-brand transition-colors">
                <img src={ASSETS.logo} alt="SultiAI logo" className="w-full h-full object-cover" />
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-surface shadow-xs" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-display text-sm sm:text-base font-black tracking-tight text-ink group-hover:text-brand transition-colors leading-none">
                Sulti<span className="text-brand">AI</span>
              </span>
              <span className="mt-0.5 hidden text-xs font-semibold leading-none text-muted min-[360px]:block">
                Language Hub
              </span>
            </div>
          </button>

          {/* User Account / Login Button */}
          <button
            onClick={() => {
              sounds.playTap();
              if (onOpenLogin) {
                onOpenLogin();
              } else if (onNavigateAction) {
                onNavigateAction('profile');
              }
            }}
            className="press flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full ring-1 ring-line transition-shadow hover:ring-brand/40"
            title={
              isLoggedIn
                ? `Account: ${userName}. Tap to view profile or switch account.`
                : 'Sign In to SultiAI'
            }
            aria-label={isLoggedIn ? `Open profile for ${userName}` : 'Sign in to SultiAI'}
          >
            <UserAvatar
              src={userAvatar}
              name={userName}
              alt=""
              className="h-full w-full"
              fallbackClassName="text-base"
              loading="eager"
              fallback={isLoggedIn ? undefined : <LogIn className="h-4 w-4 text-brand" />}
            />
          </button>
        </div>
      </header>

      {/* ROW 2: HERO GREETING BAND (same design as the Sulti AI Hub header) */}
      {showHeroGreeting && (
        <header className="hero-surface relative w-full overflow-hidden border-b border-line/70 animate-in fade-in slide-in-from-top-1 duration-300">
          {/* Ambient light blobs — matches SultiGreetingHeader */}
          <div
            className="pointer-events-none absolute -left-16 -top-20 h-52 w-52 rounded-full bg-brand/10 blur-3xl"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute -right-10 -top-14 h-40 w-40 rounded-full bg-cyan-400/10 blur-3xl"
            aria-hidden
          />

          <div className="sulti-container relative z-10 pb-4 pt-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h1 className="break-words text-[24px] font-extrabold leading-[1.15] tracking-tight text-ink min-[360px]:text-[26px]">
                  {displayGreeting.text}
                </h1>
                <p className="mt-1 text-[13px] font-medium leading-snug text-muted">
                  Speak Bisaya &amp; Filipino like a local.
                </p>
              </div>

              {/* Speaker button — pronounces the greeting out loud */}
              <button
                type="button"
                onClick={handlePlayAudio}
                title="Paminawa ang Bisaya nga pagtimbaya (Listen to native pronunciation)"
                aria-label="Play spoken greeting"
                className="press mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-brand/20 bg-brand/10 text-brand shadow-[var(--shadow-1)] transition-all hover:bg-brand/20 active:scale-[0.98] cursor-pointer"
              >
                <Volume2 className={`h-5 w-5 ${isPlayingGreeting ? 'animate-pulse' : ''}`} />
              </button>
            </div>
          </div>
        </header>
      )}
    </>
  );
};
