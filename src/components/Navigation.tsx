import React from 'react';
import { Home, BookOpen, MessageSquare, Users, User } from 'lucide-react';
import { sounds } from '../utils/soundEffects';

export type NavTab = 'home' | 'learn' | 'sulti' | 'community' | 'profile';

interface NavigationProps {
  currentTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  unreadCount?: number;
}

/**
 * Mobile bottom navigation.
 * Five stable tabs, safe-area aware, with a clear but restrained active state.
 */
export const Navigation: React.FC<NavigationProps> = ({ currentTab, onTabChange }) => {
  const tabs: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'learn', label: 'Learn', icon: BookOpen },
    { id: 'sulti', label: 'SULTI AI', icon: MessageSquare },
    { id: 'community', label: 'Community', icon: Users },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  const handleSelectTab = (tabId: NavTab) => {
    sounds.playTap();
    onTabChange(tabId);
  };

  return (
    <nav
      data-app-nav
      aria-label="Main Navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 text-ink shadow-[var(--shadow-3)] backdrop-blur-xl transition-colors"
    >
      <div className="sulti-container pb-[env(safe-area-inset-bottom)]">
        <div className="grid min-h-[var(--nav-height)] grid-cols-5 items-stretch">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = currentTab === tab.id;
            const isSulti = tab.id === 'sulti';

            return (
              <button
                key={tab.id}
                onClick={() => handleSelectTab(tab.id)}
                className={`press relative flex min-h-11 min-w-11 cursor-pointer flex-col items-center justify-center gap-0.5 px-0.5 transition-colors ${
                  isActive ? 'text-brand' : 'text-muted hover:text-ink'
                }`}
                aria-label={tab.label}
                aria-current={isActive ? 'page' : undefined}
              >
                {isActive && (
                  <span
                    className="absolute top-0 h-[3px] w-8 rounded-b-full bg-brand"
                    aria-hidden
                  />
                )}

                <span
                  className={`flex h-8 w-9 items-center justify-center rounded-[var(--radius-12)] transition-colors ${
                    isSulti
                      ? isActive
                        ? 'bg-brand text-on-brand shadow-[var(--shadow-1)]'
                        : 'border border-brand/20 bg-brand-soft text-brand'
                      : isActive
                        ? 'bg-brand-soft text-brand'
                        : 'bg-transparent text-muted'
                  }`}
                >
                  <Icon className={`h-5 w-5 ${isActive ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
                </span>

                <span
                  className={`text-[11px] leading-none tracking-tight min-[360px]:text-xs ${
                    isActive ? 'font-bold text-brand' : 'font-medium text-muted'
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
};
