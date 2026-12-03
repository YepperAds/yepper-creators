'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { FilmIcon, UserIcon } from "@/app/_components/shared/flaticon-icons";

// Just the account avatar, top-right. The logo now lives in the sidebar
// (LeftRail), so this no longer needs to be a full-width bar.
export default function Header() {
  const [avatar, setAvatar] = useState<string | null>(null);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  useEffect(() => {
    fetch('/api/auth/session', { credentials: 'include', cache: 'no-store' })
      .then((r) => r.json())
      .then((json) => setAvatar(json?.data?.user?.avatar ?? null))
      .catch(() => {});
  }, []);

  return (
    <div className="flex min-h-14 items-center justify-end px-4 pt-2 sm:px-6 sm:pt-3">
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
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--yp-accent)]"
            >
              <UserIcon className="h-4 w-4 shrink-0 text-muted" />
              Profile
            </Link>
            <Link
              href="/?panel=youtube"
              scroll={false}
              onClick={() => setProfileMenuOpen(false)}
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--yp-accent)]"
            >
              <FilmIcon className="h-4 w-4 shrink-0 text-muted" />
              Connect social accounts
            </Link>
        </nav>
      </div>
    </div>
  );
}
