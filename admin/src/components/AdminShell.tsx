'use client';

import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode, SVGProps } from 'react';
import { adminSession, useSession } from '@/lib/session';
import { useTheme } from '@/lib/themes';
import { useToast } from './Toast';
import { ThemeToggle } from './ThemeToggle';
import { CosmicBackground } from './background/CosmicBackground';
import { SultiMark } from './sulti/SultiOrb';
import { Avatar, iconBtn } from './ui';

type Icon = (props: SVGProps<SVGSVGElement>) => ReactNode;

// The session lives in localStorage, so it is unknown during SSR/prerender.
// Without this guard the shell renders the "Admins only" screen first and then
// swaps to the dashboard on hydration, flashing a false auth failure.
const subscribeToNothing = () => () => {};
const getHydrated = () => true;
const getServerHydrated = () => false;

interface NavItem {
  href: string;
  label: string;
  icon: Icon;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const navGroups: NavGroup[] = [
  {
    label: 'Overview',
    items: [{ href: '/admin', label: 'Dashboard', icon: GridIcon }],
  },
  {
    label: 'Management',
    items: [
      { href: '/admin/users', label: 'Users', icon: UsersIcon },
      { href: '/admin/monitor', label: 'DB Monitor', icon: DatabaseIcon },
      { href: '/admin/lessons', label: 'Lessons', icon: BookIcon },
      { href: '/admin/community', label: 'Community', icon: ChatIcon },
      { href: '/admin/xp', label: 'XP & Rewards', icon: BoltIcon },
      { href: '/admin/feedback', label: 'Feedback', icon: InboxIcon },
      { href: '/admin/preservation', label: 'Preservation', icon: ArchiveIcon },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { href: '/admin/ai', label: 'AI Usage', icon: SparkIcon },
      { href: '/admin/ai/tokens', label: 'AI Tokens', icon: CoinsIcon },
      { href: '/admin/audit', label: 'Audit Logs', icon: ShieldIcon },
    ],
  },
];

const allNavItems = navGroups.flatMap((g) => g.items);

const PAGE_TITLES: Record<string, string> = {
  '/admin': 'Dashboard',
  '/admin/users': 'Users',
  '/admin/monitor': 'DB Monitor',
  '/admin/lessons': 'Lessons',
  '/admin/community': 'Community',
  '/admin/ai': 'AI Usage',
  '/admin/ai/tokens': 'AI Tokens',
  '/admin/xp': 'XP & Rewards',
  '/admin/feedback': 'Feedback',
  '/admin/preservation': 'Preservation',
  '/admin/audit': 'Audit Logs',
  '/admin/settings': 'Settings',
};

function pageTitle(pathname: string): { section: string; title: string } {
  const exact = PAGE_TITLES[pathname];
  if (exact) {
    return { section: pathname === '/admin' ? 'Overview' : 'Admin', title: exact };
  }
  // Longest-prefix match so nested routes still resolve.
  let best: string | null = null;
  for (const href of Object.keys(PAGE_TITLES)) {
    if (href !== '/admin' && pathname.startsWith(href) && (!best || href.length > best.length)) {
      best = href;
    }
  }
  if (best) return { section: 'Admin', title: PAGE_TITLES[best] };
  return { section: 'Admin', title: 'Dashboard' };
}

export default function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const toast = useToast();
  const session = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  // Manual collapse for the expanded (xl) sidebar; below xl the rail is
  // icon-only automatically via responsive classes.
  const [collapsed, setCollapsed] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const hydrated = useSyncExternalStore(subscribeToNothing, getHydrated, getServerHydrated);
  const isLogin = pathname === '/admin/login';

  const closeMenu = useCallback(() => setMenuOpen(false), []);

  // While the drawer is open: lock background scroll, close on Escape, trap
  // Tab inside the dialog, move focus into it, and restore overflow on close.
  useEffect(() => {
    if (!menuOpen) return;
    const previousOverflow = document.body.style.overflow;
    const drawer = drawerRef.current;
    const focusables = () =>
      Array.from(
        drawer?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        ) ?? []
      );
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        return;
      }
      if (event.key !== 'Tab' || !drawer) return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !drawer.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !drawer.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    // Move focus into the drawer so keyboard users land inside the dialog.
    focusables()[0]?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  // Close the user dropdown on outside click / Escape.
  useEffect(() => {
    if (!userMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setUserMenuOpen(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target as HTMLElement).closest('[data-user-menu]')) setUserMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [userMenuOpen]);

  // Cmd/Ctrl+K focuses the global search.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  async function handleSignOut() {
    await adminSession.signOut();
    toast.push('info', 'Signed out.');
    router.push('/admin/login');
  }

  function handleSearchSubmit(event: React.FormEvent) {
    event.preventDefault();
    const query = searchRef.current?.value.trim().toLowerCase() ?? '';
    if (!query) return;
    const match = allNavItems.find((item) => item.label.toLowerCase().includes(query));
    if (match) router.push(match.href);
    searchRef.current?.blur();
  }

  if (isLogin) return <>{children}</>;

  if (!hydrated) {
    return (
      <>
        <CosmicBackground />
        <div className="flex min-h-screen items-center justify-center px-4">
          <div
            className="h-6 w-6 animate-spin rounded-full border-2 border-line border-t-brand"
            role="status"
            aria-label="Loading admin console"
          />
        </div>
      </>
    );
  }

  if (!session) {
    return (
      <>
        <CosmicBackground />
        <div className="flex min-h-screen flex-col items-center justify-center px-4">
          <div className="glass-2 anim-enter w-full max-w-sm rounded-card p-8 text-center">
            <SultiMark className="mx-auto" />
            <h1 className="mt-6 text-lg font-semibold tracking-tight text-ink">Admins only</h1>
            <p className="mt-2 text-sm text-ink-soft">
              You need admin access to view this dashboard.
            </p>
            <Link
              href="/admin/login"
              className="press mt-7 inline-flex w-full items-center justify-center gap-2 rounded-control bg-brand-solid px-3.5 py-2 text-sm font-semibold text-on-brand hover:bg-brand-hover"
            >
              Sign in
            </Link>
          </div>
        </div>
      </>
    );
  }

  const { section, title } = pageTitle(pathname);
  const railCollapsed = collapsed; // manual collapse applies at every breakpoint

  // `expanded` is true only for the mobile drawer, where labels always show
  // regardless of the desktop rail state.
  const renderNavLink = (item: NavItem, onNavigate?: () => void, expanded = false) => {
    const labelsHidden = railCollapsed && !expanded;
    const active =
      item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href);
    const Icon = item.icon;
    return (
      <li key={item.href}>
        <Link
          href={item.href}
          onClick={onNavigate}
          aria-current={active ? 'page' : undefined}
          title={labelsHidden ? item.label : undefined}
          aria-label={labelsHidden ? item.label : undefined}
          className={`press group relative flex items-center gap-2.5 rounded-control py-2 text-[13px] font-medium ${
            labelsHidden ? 'justify-center px-0' : 'px-3'
          } ${
            active
              ? 'bg-brand-soft text-brand-ink'
              : 'text-ink-soft hover:bg-surface-2 hover:text-ink'
          }`}
        >
          {/* 2px left accent rail — the single persistent active indicator. */}
          <span
            aria-hidden="true"
            className={`absolute top-1/2 left-0 h-4 w-[2px] -translate-y-1/2 rounded-full bg-brand transition-opacity ${
              active ? 'opacity-100' : 'opacity-0'
            }`}
          />
          <Icon
            className={`h-[18px] w-[18px] shrink-0 transition-colors ${
              active ? 'text-brand' : 'text-ink-faint group-hover:text-ink-soft'
            }`}
          />
          <span className={labelsHidden ? 'sr-only' : 'truncate'}>{item.label}</span>
        </Link>
      </li>
    );
  };

  const renderNav = (onNavigate?: () => void, expanded = false) => (
    <nav aria-label="Admin navigation" className="flex-1 overflow-y-auto px-3 py-3">
      {navGroups.map((group) => {
        const groupHidden = railCollapsed && !expanded;
        return (
          <div key={group.label} className="mb-4 last:mb-0">
            <p
              className={`mb-1 px-3 text-[11px] font-semibold tracking-[0.08em] text-ink-faint uppercase ${
                groupHidden ? 'sr-only' : ''
              }`}
            >
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => renderNavLink(item, onNavigate, expanded))}
            </ul>
          </div>
        );
      })}
    </nav>
  );

  return (
    // overflow-x-clip (not hidden) keeps position:sticky working while still
    // preventing any horizontal page scroll.
    <div className="flex min-h-screen overflow-x-clip">
      <CosmicBackground />

      {/* Sidebar: flush left edge, sticky full-height, 240px (68px when
          collapsed). Hidden below lg — mobile uses the drawer instead. */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line bg-bg-raise transition-[width] duration-200 lg:flex ${
          railCollapsed ? 'w-[68px]' : 'w-60'
        }`}
      >
        {/* Brand + collapse toggle */}
        <div
          className={`flex h-14 shrink-0 items-center border-b border-line ${
            railCollapsed ? 'justify-center px-0' : 'justify-between px-4'
          }`}
        >
          <Link
            href="/admin"
            className="flex min-w-0 items-center gap-2.5"
            aria-label="SultiAI Admin home"
          >
            <SultiMark size="sm" />
            <span
              className={`truncate text-sm font-semibold tracking-tight text-ink ${
                railCollapsed ? 'sr-only' : ''
              }`}
            >
              SultiAI Admin
            </span>
          </Link>
          {!railCollapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className={iconBtn}
            >
              <PanelLeftCloseIcon />
            </button>
          )}
        </div>
        {railCollapsed && (
          <div className="flex justify-center border-b border-line py-2">
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className={iconBtn}
            >
              <PanelLeftOpenIcon />
            </button>
          </div>
        )}

        {renderNav()}

        {/* Bottom cluster: Settings, theme, user. Extra bottom padding keeps
            the Next.js dev-tools badge from covering the avatar. */}
        <div className="shrink-0 border-t border-line px-3 pt-3 pb-20">
          <Link
            href="/admin/settings"
            aria-label={railCollapsed ? 'Settings' : undefined}
            title={railCollapsed ? 'Settings' : undefined}
            className={`press mb-2 flex items-center gap-2.5 rounded-control py-2 text-[13px] font-medium ${
              railCollapsed ? 'justify-center px-0' : 'px-3'
            } ${
              pathname.startsWith('/admin/settings')
                ? 'bg-brand-soft text-brand-ink'
                : 'text-ink-soft hover:bg-surface-2 hover:text-ink'
            }`}
          >
            <CogIcon className="h-[18px] w-[18px] shrink-0" />
            <span className={railCollapsed ? 'sr-only' : 'truncate'}>Settings</span>
          </Link>

          <div className="mb-2 flex justify-center">
            {railCollapsed ? <ThemeCycleButton /> : <ThemeToggle className="w-auto" />}
          </div>

          <div
            className={`flex items-center gap-2.5 rounded-control px-1.5 py-1.5 ${
              railCollapsed ? 'justify-center px-0' : ''
            }`}
          >
            <Avatar name={session.name} />
            <div className={`min-w-0 flex-1 ${railCollapsed ? 'sr-only' : ''}`}>
              <p className="truncate text-[13px] font-medium text-ink">{session.name}</p>
              <p className="truncate text-[11px] text-ink-faint">Administrator</p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out"
              aria-label="Sign out"
              className={`${iconBtn} ${railCollapsed ? 'hidden' : ''}`}
            >
              <LogoutIcon />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile drawer (<lg) */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            onClick={closeMenu}
            className="anim-fade absolute inset-0 h-full w-full bg-black/60"
          />
          <div
            ref={drawerRef}
            role="dialog"
            id="admin-mobile-nav"
            aria-modal="true"
            aria-label="Admin navigation"
            className="anim-drawer absolute inset-y-0 left-0 flex w-[280px] max-w-[85vw] flex-col border-r border-line bg-bg-raise"
          >
            <div className="flex h-14 items-center justify-between gap-3 border-b border-line px-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <SultiMark size="sm" />
                <p className="truncate text-sm font-semibold tracking-tight text-ink">
                  SultiAI Admin
                </p>
              </div>
              <button type="button" onClick={closeMenu} aria-label="Close menu" className={iconBtn}>
                <CloseIcon />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-3">{renderNav(closeMenu, true)}</nav>

            <div className="space-y-1 border-t border-line px-3 pt-3 pb-6">
              <Link
                href="/admin/settings"
                onClick={closeMenu}
                className={`press flex items-center gap-2.5 rounded-control px-3 py-2 text-[13px] font-medium ${
                  pathname.startsWith('/admin/settings')
                    ? 'bg-brand-soft text-brand-ink'
                    : 'text-ink-soft hover:bg-surface-2 hover:text-ink'
                }`}
              >
                <CogIcon className="h-[18px] w-[18px] shrink-0" />
                Settings
              </Link>
              <div className="flex items-center gap-2.5 rounded-control px-1.5 py-1.5">
                <Avatar name={session.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium text-ink">{session.name}</p>
                  <p className="truncate text-[11px] text-ink-faint">Administrator</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    void handleSignOut();
                  }}
                  className="press rounded-control px-2.5 py-1.5 text-[13px] font-semibold text-ink-soft hover:bg-surface-2"
                >
                  Sign out
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Content column */}
      <div className="min-w-0 flex-1">
        {/* Mobile top bar (<lg): logo, icon-only theme cycle, menu button.
            40px touch targets, single non-wrapping row. */}
        <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b border-line bg-bg/80 px-3 backdrop-blur-md lg:hidden">
          <Link
            href="/admin"
            className="flex min-w-0 items-center gap-2"
            aria-label="SultiAI Admin home"
          >
            <SultiMark size="sm" />
            <span className="truncate text-sm font-semibold tracking-tight text-ink">
              SultiAI Admin
            </span>
          </Link>
          <div className="ml-auto flex items-center gap-1">
            <ThemeCycleButton />
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Toggle menu"
              aria-expanded={menuOpen}
              aria-controls="admin-mobile-nav"
              className="press inline-flex h-10 w-10 items-center justify-center rounded-control text-ink-faint hover:bg-surface-2 hover:text-ink"
            >
              {menuOpen ? <CloseIcon /> : <MenuIcon />}
            </button>
          </div>
        </header>

        {/* Desktop topbar (lg+): breadcrumb/title, search, user menu */}
        <header className="sticky top-0 z-30 hidden h-14 items-center gap-3 border-b border-line bg-bg/80 px-6 backdrop-blur-md lg:flex">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-medium tracking-wide text-ink-faint">
              {section}
            </p>
            <h1 className="truncate text-sm font-semibold tracking-tight text-ink">{title}</h1>
          </div>

          <form onSubmit={handleSearchSubmit} className="relative hidden sm:block">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-ink-faint" />
            <input
              ref={searchRef}
              type="search"
              placeholder="Search…"
              aria-label="Global search"
              className="h-8 w-48 rounded-control border border-line bg-surface-2 pr-10 pl-8 text-[13px] text-ink placeholder:text-ink-faint focus:border-brand/50 focus:outline-none lg:w-56"
            />
            <kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] font-medium text-ink-faint">
              ⌘K
            </kbd>
          </form>

          <div className="relative" data-user-menu>
            <button
              type="button"
              onClick={() => setUserMenuOpen((v) => !v)}
              aria-label="Account menu"
              aria-expanded={userMenuOpen}
              className="press flex items-center gap-2 rounded-control px-1.5 py-1 hover:bg-surface-2"
            >
              <Avatar name={session.name} className="h-7 w-7 text-[10px]" />
              <span className="hidden max-w-[120px] truncate text-[13px] font-medium text-ink md:inline">
                {session.name.split(' ')[0]}
              </span>
            </button>
            {userMenuOpen && (
              <div className="anim-pop absolute top-full right-0 z-50 mt-1 w-48 rounded-card border border-line bg-surface-strong p-1 shadow-lg">
                <div className="border-b border-line px-3 py-2">
                  <p className="truncate text-[13px] font-medium text-ink">{session.name}</p>
                  <p className="truncate text-[11px] text-ink-faint">Administrator</p>
                </div>
                <Link
                  href="/admin/settings"
                  onClick={() => setUserMenuOpen(false)}
                  className="mt-1 flex items-center gap-2 rounded-control px-3 py-2 text-[13px] text-ink-soft hover:bg-surface-2 hover:text-ink"
                >
                  <CogIcon className="h-4 w-4" />
                  Settings
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false);
                    void handleSignOut();
                  }}
                  className="flex w-full items-center gap-2 rounded-control px-3 py-2 text-left text-[13px] text-danger hover:bg-danger-soft"
                >
                  <LogoutIcon />
                  Sign out
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Keyed on the route so navigation reads as movement, not a cut. */}
        <main
          key={pathname}
          className="anim-enter mx-auto w-full max-w-[1400px] px-4 py-4 md:px-6 md:py-6"
        >
          {children}
        </main>
      </div>
    </div>
  );
}

/**
 * Compact theme control for the icon rail, where the full 4-button segmented
 * control cannot fit. Shows the active theme's icon and cycles on click.
 */
function ThemeCycleButton() {
  const { themeName, themeList, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false
  );
  const active = themeList.find((t) => t.id === themeName) ?? themeList[0];

  function cycle() {
    const idx = themeList.findIndex((t) => t.id === themeName);
    const next = themeList[(idx + 1) % themeList.length];
    setTheme(next.id);
  }

  return (
    <button
      type="button"
      onClick={cycle}
      aria-label={`Color theme: ${active.label}. Activate to switch.`}
      title={`${active.label} — click to switch theme`}
      className={`${iconBtn} h-10 w-10`}
    >
      <ThemeGlyph id={mounted ? themeName : 'midnightTeal'} />
    </button>
  );
}

function ThemeGlyph({ id }: { id: string }) {
  // Single-color glyphs matching ThemeToggle's icon set.
  if (id === 'warmCyberSunset') {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2.01-1.5-2.5S6 8.5 6 10c0 1.5 1 2.5 2.5 2.5" />
        <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.72 0 1.44-.07 2.12-.2" />
        <path d="M14 9a2 2 0 0 1 2 2c0 1.38-.5 2.01-1.5 2.5S14 15.5 14 14c0-1.5 1-2.5 2.5-2.5" />
      </svg>
    );
  }
  if (id === 'obsidianEmerald') {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 3L1 9l11 11 11-11-11-11z" />
        <path d="M12 3v18M1 9l11 11M23 9l-11 11" />
      </svg>
    );
  }
  if (id === 'softAcademicLight') {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
    );
  }
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  );
}

/* ─── Icons — single inline set, 1.5px stroke, 16–18px ────────────── */

function iconBase(props: SVGProps<SVGSVGElement>) {
  return {
    width: 18,
    height: 18,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    ...props,
  };
}

function GridIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase(props)}>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
    </svg>
  );
}

function UsersIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase(props)}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function DatabaseIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase(props)}>
      <ellipse cx="12" cy="5" rx="8" ry="2.75" />
      <path d="M4 5v14c0 1.5 3.6 2.75 8 2.75s8-1.25 8-2.75V5" />
      <path d="M4 12c0 1.5 3.6 2.75 8 2.75s8-1.25 8-2.75" />
    </svg>
  );
}

function BookIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase(props)}>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
    </svg>
  );
}

function ChatIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase(props)}>
      <path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 8.5 8.5 0 0 1-3.8-.9L3 21l1.9-5.1A8.4 8.4 0 0 1 12 3.1a8.4 8.4 0 0 1 9 8.4z" />
    </svg>
  );
}

function SparkIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase(props)}>
      <path d="M12 2.5l1.9 5.1 5.1 1.9-5.1 1.9L12 16.5l-1.9-5.1L5 9.5l5.1-1.9z" />
      <path d="M18.5 16.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" />
    </svg>
  );
}

function BoltIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase(props)}>
      <path d="M13 2L4.5 13.5H11l-1 8.5 8.5-11.5H12z" />
    </svg>
  );
}

function CoinsIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase(props)}>
      <ellipse cx="12" cy="6" rx="7" ry="3" />
      <path d="M5 6v6c0 1.66 3.13 3 7 3s7-1.34 7-3V6" />
      <path d="M5 12v6c0 1.66 3.13 3 7 3s7-1.34 7-3v-6" />
    </svg>
  );
}

function InboxIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase(props)}>
      <path d="M21 12h-6l-2 3h-2l-2-3H3" />
      <path d="M5.5 5h13l2.5 7v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-6z" />
    </svg>
  );
}

function ArchiveIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase(props)}>
      <rect x="3" y="4" width="18" height="4" rx="1" />
      <path d="M5 8v11a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8" />
      <path d="M10 12h4" />
    </svg>
  );
}

function ShieldIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase(props)}>
      <path d="M12 22s8-3.6 8-10V5.5L12 2 4 5.5V12c0 6.4 8 10 8 10z" />
      <path d="M9 11.5l2 2 4-4.5" />
    </svg>
  );
}

function CogIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase(props)}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a1.7 1.7 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  );
}

function SearchIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase(props)}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function LogoutIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase({ width: 16, height: 16, ...props })}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="M16 17l5-5-5-5M21 12H9" />
    </svg>
  );
}

function MenuIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase(props)}>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

function CloseIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase(props)}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

function PanelLeftCloseIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase({ width: 16, height: 16, ...props })}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4v16" />
      <path d="m16 10-2 2 2 2" />
    </svg>
  );
}

function PanelLeftOpenIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase({ width: 16, height: 16, ...props })}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4v16" />
      <path d="m14 10 2 2-2 2" />
    </svg>
  );
}
