'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  BellIcon,
  UserIcon,
  FilmIcon,
  Cog6ToothIcon,
  ArrowLeftEndOnRectangleIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
  LinkIcon,
  PlusIcon,
} from '@/app/_components/shared/flaticon-icons';
import { useOptionalStage } from './stage/StageProvider';

// Top bar of the Spotify-style shell: home + search in the middle, account
// actions on the right. Search lives in the URL (?q=) so the feed, the back
// button and shared links all agree on what's being searched.
export default function Header() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const stage = useOptionalStage();
  const urlQuery = searchParams.get('q') ?? '';
  const panel = searchParams.get('panel');
  const [query, setQuery] = useState(urlQuery);
  const [syncedQuery, setSyncedQuery] = useState(urlQuery);
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [copied, setCopied] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const isHome = pathname === '/' && !panel;

  // Keep the box in sync when the URL changes from elsewhere (back button).
  if (syncedQuery !== urlQuery) {
    setSyncedQuery(urlQuery);
    setQuery(urlQuery);
  }

  // "/" focuses search, like most media apps.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.key !== '/' || target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      event.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const pushQuery = (value: string) => {
    const next = new URLSearchParams();
    if (value.trim()) next.set('q', value);
    const href = next.toString() ? `/?${next}` : '/';
    if (isHome) router.replace(href, { scroll: false });
    else router.push(href, { scroll: false });
  };

  useEffect(() => {
    if (query === urlQuery) return;
    if (!isHome && !query.trim()) return;
    const timer = setTimeout(() => pushQuery(query), 220);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    } finally {
      window.location.href = '/login';
    }
  };

  const copyPageLink = async () => {
    const url = stage?.user?.creatorPageUrl;
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.open(url, '_blank', 'noopener');
    }
  };

  const avatar = stage?.user?.avatar ?? null;
  const pageUrl = stage?.user?.creatorPageUrl ?? null;

  return (
    <header className="flex h-16 shrink-0 items-center gap-2 px-3 sm:gap-3 sm:px-4 md:h-[60px] md:px-0">
      <Link href="/" className="flex shrink-0 items-center md:hidden" aria-label="Yepper home">
        <Image src="/logos/yepper-logo.png" alt="Yepper" width={36} height={36} priority className="h-9 w-9 object-contain" />
      </Link>

      <label className="yp-glass-panel group flex h-11 min-w-0 flex-1 items-center gap-3 rounded-full px-4 transition-shadow focus-within:ring-2 focus-within:ring-coral md:max-w-[560px]">
        <MagnifyingGlassIcon className="h-5 w-5 shrink-0 text-subtle group-focus-within:text-coral-text" />
        <input
          ref={searchRef}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter') pushQuery(query); }}
          placeholder="Search creators, channels, websites…"
          aria-label="Search creators, channels and websites"
          className="min-w-0 flex-1 appearance-none border-0 bg-transparent text-[15px] text-main shadow-none outline-none ring-0 placeholder:text-subtle focus:outline-none focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {query ? (
          <button type="button" onClick={() => { setQuery(''); pushQuery(''); }} aria-label="Clear search" className="flex h-7 w-7 items-center justify-center rounded-full text-subtle hover:bg-glass hover:text-main">
            <XMarkIcon className="h-4 w-4" />
          </button>
        ) : (
          <kbd className="hidden h-6 items-center rounded-md border border-hairline bg-glass px-2 font-sans text-xs font-semibold text-subtle lg:flex">/</kbd>
        )}
      </label>

      <span className="hidden flex-1 lg:block" />

      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        {stage && (
          <button
            type="button"
            onClick={stage.openAccountChooser}
            className="hidden h-10 items-center gap-2 rounded-full bg-coral px-4 text-sm font-bold text-on-inverse shadow-[0_6px_20px_rgba(232,71,43,0.35)] transition-transform hover:scale-[1.03] hover:bg-coral-dark active:scale-[0.98] lg:inline-flex"
          >
            <PlusIcon className="h-4 w-4" strokeWidth={2.5} />
            List your channel
          </button>
        )}
        {pageUrl && stage && (
          <button
            type="button"
            onClick={stage.openDapy}
            title="dapY: turn a deal you agreed with a client into a payment link"
            className="flex h-10 items-center gap-1.5 rounded-full bg-glass px-3 text-sm font-semibold text-main ring-1 ring-hairline transition-colors hover:bg-glass-strong sm:px-4"
          >
            <PlusIcon className="h-4 w-4" strokeWidth={2.5} />
            <span className="font-(--font-display) font-extrabold tracking-tight">dap<span className="text-coral-text">Y</span></span>
          </button>
        )}
        {pageUrl && (
          <button
            type="button"
            onClick={() => void copyPageLink()}
            title={pageUrl}
            className="yp-glass-panel hidden h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold text-main transition-colors hover:bg-glass-strong xl:inline-flex"
          >
            <LinkIcon className="h-4 w-4" />
            {copied ? 'Link copied!' : 'Your page link'}
          </button>
        )}
        <Link
          href="/?panel=notifications"
          scroll={false}
          aria-label="Notifications"
          title="Notifications"
          className="flex h-10 w-10 items-center justify-center rounded-full text-subtle transition-colors hover:bg-glass hover:text-main"
        >
          <BellIcon className="h-5 w-5" />
        </Link>

        <div
          className="relative"
          onBlur={(event) => {
            if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false);
          }}
        >
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label="Open account menu"
            aria-expanded={menuOpen}
            aria-controls="account-menu"
            className="yp-avatar flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-glass-strong ring-2 ring-transparent transition-shadow hover:ring-coral focus-visible:outline-none focus-visible:ring-coral"
          >
            {avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatar} alt="" className="h-full w-full object-cover" />
            ) : (
              <UserIcon className="h-5 w-5 text-subtle" />
            )}
          </button>
          <nav
            id="account-menu"
            aria-label="Account menu"
            hidden={!menuOpen}
            className="absolute right-0 top-full z-[60] mt-2 w-64 rounded-2xl bg-panel-solid p-1.5 shadow-2xl ring-1 ring-hairline"
          >
            {stage?.user?.name && (
              <div className="flex items-center gap-3 px-3 pb-3 pt-2.5">
                <span className="yp-avatar flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-glass-strong">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {avatar ? <img src={avatar} alt="" className="h-full w-full object-cover" /> : <UserIcon className="h-4 w-4 text-subtle" />}
                </span>
                <span className="min-w-0 truncate text-[15px] font-bold text-main">{stage.user.name}</span>
              </div>
            )}
            <MenuLink href="/?panel=profile" icon={UserIcon} label="Profile" onClick={() => setMenuOpen(false)} />
            {pageUrl && <MenuLink href={pageUrl} external icon={LinkIcon} label="View your public page" onClick={() => setMenuOpen(false)} />}
            <MenuLink href="/?panel=youtube" icon={FilmIcon} label="Connect social accounts" onClick={() => setMenuOpen(false)} />
            <MenuLink href="/?panel=settings" icon={Cog6ToothIcon} label="Settings" onClick={() => setMenuOpen(false)} />
            {stage && (
              <button type="button" onClick={() => { setMenuOpen(false); stage.openAccountChooser(); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-main transition-colors hover:bg-glass lg:hidden">
                <PlusIcon className="h-4 w-4 shrink-0 text-subtle" />
                List your channel
              </button>
            )}
            <div className="my-1 h-px bg-hairline" />
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-main transition-colors hover:bg-glass"
            >
              <ArrowLeftEndOnRectangleIcon className="h-4 w-4 shrink-0 text-subtle" />
              {loggingOut ? 'Signing out…' : 'Log out'}
            </button>
          </nav>
        </div>
      </div>
    </header>
  );
}

function MenuLink({ href, icon: Icon, label, onClick, external = false }: {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  onClick: () => void;
  external?: boolean;
}) {
  return (
    <Link
      href={href}
      scroll={false}
      onClick={onClick}
      {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}
      className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-main transition-colors hover:bg-glass focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral"
    >
      <Icon className="h-4 w-4 shrink-0 text-subtle" />
      {label}
    </Link>
  );
}
