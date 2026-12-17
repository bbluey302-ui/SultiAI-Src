import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Clock, Globe2, Lock, MapPin, Search, X } from 'lucide-react';
import {
  ALL_LANGUAGES,
  LanguageCatalogEntry,
  PHILIPPINE_LANGUAGES,
  WORLDWIDE_LANGUAGES,
} from '../../data/languageCatalog';

interface LanguageSelectorModalProps {
  open: boolean;
  title: string;
  selectedId: string;
  recentIds?: string[];
  /** 'all' shows Philippine + worldwide sections; 'philippine' restricts the catalog to PH languages & dialects. */
  scope?: 'all' | 'philippine';
  /**
   * 'target' is used by Target-language pickers: only Philippine languages with
   * translationSupported stay selectable; every other catalog entry (Worldwide
   * languages and any unsupported item) renders disabled under "Coming Soon".
   * 'voice' is used by Voice Agent target pickers: every Philippine language
   * and dialect stays selectable (non-native Cebuano/Bisaya research scope);
   * worldwide languages are excluded from the list entirely.
   * Source pickers keep the default 'all' behavior.
   */
  selectionMode?: 'all' | 'target' | 'voice';
  onSelect: (language: LanguageCatalogEntry) => void;
  onClose: () => void;
}

function matchesQuery(lang: LanguageCatalogEntry, query: string): boolean {
  if (!query) return true;
  const q = query.toLowerCase();
  if (lang.name.toLowerCase().includes(q)) return true;
  if (lang.isoCode.toLowerCase().includes(q)) return true;
  return Boolean(lang.aliases?.some((alias) => alias.toLowerCase().includes(q)));
}

export const LanguageSelectorModal: React.FC<LanguageSelectorModalProps> = ({
  open,
  title,
  selectedId,
  recentIds = [],
  scope = 'all',
  selectionMode = 'all',
  onSelect,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 60);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  const trimmedQuery = query.trim();

  // Target pickers only allow Philippine languages that are enabled for
  // translation; voice pickers allow every Philippine language and dialect.
  // Everything else is surfaced under "Coming Soon".
  const isComingSoon = (lang: LanguageCatalogEntry) => {
    if (selectionMode === 'target') {
      return !(lang.category === 'philippine' && lang.translationSupported);
    }
    if (selectionMode === 'voice') {
      return lang.category !== 'philippine';
    }
    return false;
  };

  const recentLanguages = useMemo(() => {
    if (trimmedQuery) return [];
    return recentIds
      .map((id) => ALL_LANGUAGES.find((l) => l.id === id))
      .filter((l): l is LanguageCatalogEntry => Boolean(l))
      .filter((l) => !isComingSoon(l));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recentIds, trimmedQuery, selectionMode]);

  const filteredPhilippine = useMemo(
    () => PHILIPPINE_LANGUAGES.filter((l) => matchesQuery(l, trimmedQuery) && !isComingSoon(l)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [trimmedQuery, selectionMode]
  );

  const filteredWorldwide = useMemo(
    () =>
      scope === 'philippine'
        ? []
        : WORLDWIDE_LANGUAGES.filter((l) => matchesQuery(l, trimmedQuery) && !isComingSoon(l)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scope, trimmedQuery, selectionMode]
  );

  const filteredComingSoon = useMemo(
    () =>
      selectionMode !== 'all'
        ? (scope === 'philippine' ? PHILIPPINE_LANGUAGES : ALL_LANGUAGES).filter(
            (l) => matchesQuery(l, trimmedQuery) && isComingSoon(l)
          )
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scope, trimmedQuery, selectionMode]
  );

  if (!open) return null;

  const renderRow = (lang: LanguageCatalogEntry, comingSoon = false) => {
    const isSelected = lang.id === selectedId;
    return (
      <button
        key={lang.id}
        type="button"
        disabled={comingSoon}
        onClick={() => {
          if (comingSoon) return;
          onSelect(lang);
          onClose();
        }}
        className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition-colors ${
          comingSoon
            ? 'bg-transparent border border-transparent text-ink/70 cursor-not-allowed'
            : `cursor-pointer ${
                isSelected
                  ? 'bg-brand-soft border border-brand/30 text-brand'
                  : 'bg-transparent hover:bg-canvas border border-transparent text-ink'
              }`
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold truncate">{lang.name}</span>
            <span className="shrink-0 text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-canvas border border-line text-muted">
              {lang.isoCode}
            </span>
            {comingSoon && (
              <span className="shrink-0 inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-canvas border border-line text-muted">
                <Lock className="w-2.5 h-2.5" />
                Coming Soon
              </span>
            )}
          </div>
        </div>
        {!comingSoon && isSelected && <Check className="w-4 h-4 shrink-0 text-brand" />}
      </button>
    );
  };

  const hasResults =
    recentLanguages.length > 0 ||
    filteredPhilippine.length > 0 ||
    filteredWorldwide.length > 0 ||
    filteredComingSoon.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[85vh] bg-surface border border-line rounded-t-3xl sm:rounded-2xl shadow-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 pt-4 pb-3 border-b border-line flex items-center justify-between gap-3">
          <h2 className="text-base font-bold text-ink">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close language selector"
            className="w-9 h-9 rounded-xl bg-canvas border border-line text-muted hover:text-ink flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search */}
        <div className="px-4 py-3 border-b border-line/70">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-muted absolute left-3 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                scope === 'philippine'
                  ? 'Search Philippine languages or dialects...'
                  : 'Search Philippine or worldwide languages...'
              }
              className="w-full pl-9 pr-9 py-2.5 rounded-xl bg-canvas border border-line text-sm text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand/40"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 p-1 text-muted hover:text-ink cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Catalog */}
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
          {!hasResults && (
            <p className="py-8 text-center text-sm text-muted">
              No languages found matching &ldquo;{trimmedQuery}&rdquo;.
            </p>
          )}

          {recentLanguages.length > 0 && (
            <div className="space-y-1">
              <div className="px-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                <Clock className="w-3.5 h-3.5 text-brand" />
                Recently Used
              </div>
              <div className="space-y-1">{recentLanguages.map((l) => renderRow(l))}</div>
            </div>
          )}

          {filteredPhilippine.length > 0 && (
            <div className="space-y-1">
              <div className="px-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-brand">
                <MapPin className="w-3.5 h-3.5" />
                Philippine Languages
              </div>
              <div className="space-y-1">{filteredPhilippine.map((l) => renderRow(l))}</div>
            </div>
          )}

          {filteredWorldwide.length > 0 && (
            <div className="space-y-1">
              <div className="px-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                <Globe2 className="w-3.5 h-3.5 text-brand" />
                Worldwide Languages
              </div>
              <div className="space-y-1">{filteredWorldwide.map((l) => renderRow(l))}</div>
            </div>
          )}

          {filteredComingSoon.length > 0 && (
            <div className="space-y-1">
              <div className="px-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                <Lock className="w-3.5 h-3.5 text-muted" />
                Coming Soon
              </div>
              <div className="space-y-1">{filteredComingSoon.map((l) => renderRow(l, true))}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
