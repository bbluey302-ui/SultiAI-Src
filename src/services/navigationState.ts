import type { NavTab } from '../components/Navigation';

/**
 * Main-tab navigation state.
 *
 * The app is a single-page React app with no router, so `currentTab` used to
 * live only in component state and snapped back to Home on every refresh.
 * Persist it in both the URL (`?tab=learn`) and localStorage:
 *   - the URL makes a refresh restore the same screen;
 *   - localStorage is the fallback when a redirect (e.g. Supabase OAuth)
 *     strips the query string.
 *
 * A query parameter is used instead of a hash because Supabase email links
 * return tokens in `#access_token=...`, and the auth callback clears the hash.
 */

const TAB_PARAM = 'tab';
const TAB_STORAGE_KEY = 'sultiai_current_tab';
const VALID_TABS: readonly NavTab[] = ['home', 'learn', 'sulti', 'community', 'profile'];

function isNavTab(value: unknown): value is NavTab {
  return typeof value === 'string' && (VALID_TABS as readonly string[]).includes(value);
}

export function getTabFromUrl(): NavTab | null {
  if (typeof window === 'undefined') return null;
  const value = new URLSearchParams(window.location.search).get(TAB_PARAM);
  return isNavTab(value) ? value : null;
}

export function getStoredTab(): NavTab | null {
  if (typeof window === 'undefined') return null;
  try {
    const value = localStorage.getItem(TAB_STORAGE_KEY);
    return isNavTab(value) ? value : null;
  } catch {
    return null;
  }
}

/** URL first, then the last tab saved on this device. */
export function readInitialTab(): NavTab {
  return getTabFromUrl() ?? getStoredTab() ?? 'home';
}

export function storeTab(tab: NavTab): void {
  try {
    localStorage.setItem(TAB_STORAGE_KEY, tab);
  } catch {
    // ignore (private mode / storage disabled)
  }
}

/**
 * Reflect the tab in the address bar. `push` is for user-initiated tab taps so
 * Back/Forward work; `replace` is for boot/auth-restored state so we don't add
 * a history entry the learner never created.
 */
export function writeTabToUrl(tab: NavTab, mode: 'push' | 'replace'): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (tab === 'home') url.searchParams.delete(TAB_PARAM);
  else url.searchParams.set(TAB_PARAM, tab);

  const target = `${url.pathname}${url.search}${url.hash}`;
  if (mode === 'push') window.history.pushState({ sultiaiTab: tab }, '', target);
  else window.history.replaceState(window.history.state, '', target);
}

export function clearTabState(): void {
  try {
    localStorage.removeItem(TAB_STORAGE_KEY);
  } catch {
    // ignore
  }
  writeTabToUrl('home', 'replace');
}
