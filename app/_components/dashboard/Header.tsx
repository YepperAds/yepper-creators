'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { FilmIcon, UserIcon } from "@/app/_components/shared/flaticon-icons";

// Just the account avatar, top-right. The logo now lives in the sidebar
// (LeftRail), so this no longer needs to be a full-width bar.
export default function Header() {
  const [avatar, setAvatar] = useState<string | null>(null);
  const [creatorPageUrl, setCreatorPageUrl] = useState<string | null>(null);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
    fetch('/api/auth/session', { credentials: 'include', cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Could not load the current user session');
        return response.json();
      })
      .then(async (json) => {
        const user = json?.data?.user;
        setAvatar(user?.avatar ?? null);
        const userId = user?.id ?? user?._id ?? user?.user_uuid;
        if (!json?.success || !userId) return;

        const response = await fetch(`/api/social/stats?user_uuid=${encodeURIComponent(userId)}`, {
          credentials: 'include',
          cache: 'no-store',
        });
        if (!response.ok) throw new Error('Could not load connected social accounts');
        const social = await response.json();
        if (!social?.success || !Array.isArray(social.data) || social.data.length === 0) return;

        const slug = String(user.username || userId).trim();
        if (slug) setCreatorPageUrl(`https://yepper.cc/${encodeURIComponent(slug)}`);
      })
      .catch((error) => console.error('[dashboard-header] Could not load creator page link:', error));
  }, []);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    document.documentElement.style.colorScheme = next;
    localStorage.setItem('yepper-theme', next);
    document.cookie = `yepper-theme=${next}; path=/; max-age=31536000; samesite=lax`;
    setTheme(next);
  };

  return (
    <div className="flex min-h-14 items-center justify-end gap-2 px-4 pt-2 sm:px-6 sm:pt-3">
      {creatorPageUrl && (
        <Link
          href={creatorPageUrl}
          target="_blank"
          rel="noreferrer"
          aria-label="Open your public creator page"
          className="mr-1 max-w-[min(48vw,22rem)] truncate rounded-lg px-2 py-2 text-xs font-semibold text-main underline decoration-border underline-offset-4 transition-colors hover:text-coral-text sm:px-3 sm:text-sm"
        >
          {creatorPageUrl}
        </Link>
      )}
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface-2 text-main transition-colors hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--yp-accent)]"
      >
        {theme === 'dark' ? (
          <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="1.8" aria-hidden="true">
            <circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.66 6.34l1.41-1.41" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="1.8" aria-hidden="true">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" />
          </svg>
        )}
      </button>
      <div
        className="relative"
        onBlur={(event) => {
          if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
            setProfileMenuOpen(false);
          }
        }}
      >
        <button
          type="button"
          onClick={() => setProfileMenuOpen((open) => !open)}
          aria-label="Open profile menu"
          aria-expanded={profileMenuOpen}
          aria-controls="profile-menu"
          className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-2 transition-colors duration-150 hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--yp-accent)]"
        >
          {avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatar} alt="" className="h-full w-full object-cover" />
          ) : (
            <UserIcon className="h-5 w-5 text-subtle" />
          )}
        </button>
        <nav
          id="profile-menu"
          aria-label="Profile menu"
          hidden={!profileMenuOpen}
          className="absolute right-0 top-full z-50 mt-2 w-56 rounded-lg bg-surface-2 p-1.5 shadow-xl"
        >
            <Link
              href="/?panel=profile"
              scroll={false}
              onClick={() => setProfileMenuOpen(false)}
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-main transition-colors duration-150 hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--yp-accent)]"
            >
              <UserIcon className="h-4 w-4 shrink-0 text-muted" />
              Profile
            </Link>
            <Link
              href="/?panel=youtube"
              scroll={false}
              onClick={() => setProfileMenuOpen(false)}
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-main transition-colors duration-150 hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--yp-accent)]"
            >
              <FilmIcon className="h-4 w-4 shrink-0 text-muted" />
              Connect social accounts
            </Link>
        </nav>
      </div>
    </div>
  );
}
